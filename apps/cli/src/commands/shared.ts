import type { ApiPermissionSet } from "@repo/auth"
import type { CreatedManagedApiKey, ManagedApiKey, ManagedApiKeyList } from "@repo/auth/server"
import {
  createApiOperationsClient,
  type ApiClientOperationResult,
  type ApiOperationsClient,
} from "@repo/api-client/client"
import { Effect } from "effect"

import { createApiClient, type FetchLike } from "../api-client.js"
import { createCliEnv, resolveApiBaseUrl } from "../env.js"
import { ApiRequestConfigError } from "../errors.js"
import { failure, success, type CliFailure, type CliResult } from "../output.js"

export type CommandOptions = {
  apiKey?: string
  apiKeyManager?: ApiKeyManager
  apiUrl?: string
  cwd?: string
  direct?: boolean
  env?: NodeJS.ProcessEnv
  fetch?: FetchLike
}

export type ApiKeyManager = {
  createApiKey: (input: {
    configId: string
    expiresIn?: number
    metadata?: unknown
    name: string
    organizationId?: string
    permissions?: ApiPermissionSet
    userId: string
  }) => Promise<CreatedManagedApiKey>
  listApiKeys: (input: {
    configId?: string
    limit?: number
    offset?: number
    organizationId?: string
    userId?: string
  }) => Promise<ManagedApiKeyList>
  revokeApiKey: (input: {
    configId: string
    keyId: string
    userId: string
  }) => Promise<ManagedApiKey>
}

export type ApiProbe<T> =
  | {
      data: T
      ok: true
      status: number
      target: string
    }
  | {
      error: CliFailure["error"]
      ok: false
      status?: number
      target?: string
    }

export type ApiRequestOptions =
  | {
      method?: "GET"
    }
  | {
      body: unknown
      method: "PATCH" | "POST"
    }
  | {
      method: "DELETE"
    }

export const runApiCommandEffect = Effect.fn("cli.commands.runApiCommand")(function* <T>(
  command: string,
  path: string,
  options: CommandOptions,
  request: ApiRequestOptions = {
    method: "GET",
  }
) {
  return yield* Effect.match(requestApiEffect<T>(path, options, request), {
    onFailure: (error): CliResult<T> => commandFailure(command, error),
    onSuccess: (response): CliResult<T> =>
      success({
        command,
        data: response.data,
        status: response.status,
        target: response.target,
      }),
  })
})

export const runApiOperationCommandEffect = Effect.fn("cli.commands.runApiOperationCommand")(
  function* <T>(
    command: string,
    options: CommandOptions,
    request: (client: ApiOperationsClient) => Effect.Effect<ApiClientOperationResult<T>>
  ) {
    return yield* Effect.match(
      Effect.gen(function* () {
        const client = yield* createApiOperationsClientEffect(options)

        return yield* request(client)
      }),
      {
        onFailure: (error): CliResult<T> => commandFailure(command, error),
        onSuccess: (result): CliResult<T> => {
          if (!result.ok) {
            return commandFailure<T>(command, result.error)
          }

          return success({
            command,
            data: result.data,
            status: result.status,
            target: result.target,
          })
        },
      }
    )
  }
)

export const runApiProbeEffect = Effect.fn("cli.commands.runApiProbe")(function* <T>(
  path: string,
  options: CommandOptions
) {
  return yield* Effect.match(requestApiEffect<T>(path, options), {
    onFailure: (error): ApiProbe<T> => {
      const result = commandFailure<T>("probe", error)

      return {
        error: result.error,
        ok: false,
        status: result.status,
        target: result.target,
      }
    },
    onSuccess: (response): ApiProbe<T> => ({
      data: response.data,
      ok: true,
      status: response.status,
      target: response.target,
    }),
  })
})

export function commandFailure<T>(command: string, error: unknown): CliFailure<T> {
  const errorBody = readErrorBody(error)

  return failure({
    command,
    error: {
      body: errorBody,
      code: readErrorCode(error, errorBody),
      message: readErrorMessage(error, errorBody),
    },
    status: readErrorStatus(error),
    target: readErrorTarget(error),
  })
}

const createApiOperationsClientEffect = Effect.fn("cli.commands.createApiOperationsClient")(
  function* (options: CommandOptions) {
    return yield* Effect.try({
      try: () => {
        const env = createCliEnv(options.env)
        const baseUrl = resolveApiBaseUrl({
          apiUrl: options.apiUrl,
          direct: options.direct,
          env,
        })

        return createApiOperationsClient({
          apiKey: options.apiKey,
          baseUrl,
          fetch: options.fetch,
        })
      },
      catch: (cause) =>
        new ApiRequestConfigError({
          cause,
          message: cause instanceof Error ? cause.message : String(cause),
        }),
    })
  }
)

const requestApiEffect = Effect.fn("cli.commands.requestApi")(function* <T>(
  path: string,
  options: CommandOptions,
  request: ApiRequestOptions = {
    method: "GET",
  }
) {
  const client = yield* Effect.try({
    try: () => {
      const env = createCliEnv(options.env)
      const baseUrl = resolveApiBaseUrl({
        apiUrl: options.apiUrl,
        direct: options.direct,
        env,
      })

      return createApiClient({
        apiKey: options.apiKey,
        baseUrl,
        fetch: options.fetch,
      })
    },
    catch: (cause) =>
      new ApiRequestConfigError({
        cause,
        message: cause instanceof Error ? cause.message : String(cause),
      }),
  })

  switch (request.method) {
    case undefined:
    case "GET":
      return yield* client.getJsonEffect<T>(path)
    case "DELETE":
      return yield* client.deleteJsonEffect<T>(path)
    case "PATCH":
      return yield* client.patchJsonEffect<T>(path, request.body)
    case "POST":
      return yield* client.postJsonEffect<T>(path, request.body)
  }
})

function readErrorBody(error: unknown): unknown {
  if (!isRecord(error) || !("body" in error)) {
    return undefined
  }

  return error.body
}

function readErrorMessage(error: unknown, body: unknown): string {
  const bodyMessage = readStringProperty(body, "message")

  if (bodyMessage !== undefined && bodyMessage.length > 0) {
    return bodyMessage
  }

  const bodyError = readStringProperty(body, "error")

  if (bodyError !== undefined && bodyError.length > 0) {
    return bodyError
  }

  const errorMessage = readStringProperty(error, "message")

  if (errorMessage !== undefined && errorMessage.length > 0) {
    return errorMessage
  }

  return error instanceof Error ? error.message : String(error)
}

function readErrorCode(error: unknown, body?: unknown): string | undefined {
  return readStringProperty(body, "code") ?? readStringProperty(error, "code")
}

function readErrorStatus(error: unknown): number | undefined {
  return readNumberProperty(error, "statusCode") ?? readNumberProperty(error, "status")
}

function readErrorTarget(error: unknown): string | undefined {
  return readStringProperty(error, "target")
}

function readStringProperty(value: unknown, property: string): string | undefined {
  if (!isRecord(value)) {
    return undefined
  }

  const candidate = value[property]

  return typeof candidate === "string" ? candidate : undefined
}

function readNumberProperty(value: unknown, property: string): number | undefined {
  if (!isRecord(value)) {
    return undefined
  }

  const candidate = value[property]

  return typeof candidate === "number" ? candidate : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
