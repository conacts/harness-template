import {
  createDoctorReportEffect,
  resolveHarnessContextEffect,
  type HarnessDoctorReport,
} from "@repo/harness"
import type { ApiPermissionSet } from "@repo/auth"
import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import type { CreatedManagedApiKey, ManagedApiKey, ManagedApiKeyList } from "@repo/auth/server"
import { Effect } from "effect"

import { createApiClient, type FetchLike } from "./api-client.js"
import { createCliEnv, resolveApiBaseUrl } from "./env.js"
import { ApiRequestConfigError } from "./errors.js"
import { failure, success, type CliFailure, type CliResult } from "./output.js"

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
    configId?: string
    keyId: string
    userId: string
  }) => Promise<ManagedApiKey>
}

export type HealthResponse = OperationResponse<"getHealth", 200>

export type ReadinessResponse = OperationResponse<"getReady", 200>

export type IdentityResponse = OperationResponse<"getIdentity", 200>

export type ApiKeyContextResponse = OperationResponse<"getApiKeyContext", 200>

export type WorkspaceResponse = OperationResponse<"getWorkspace", 200>

export type WorkspaceListResponse = OperationResponse<"listWorkspaces", 200>

export type DeleteWorkspaceResponse = OperationResponse<"deleteWorkspace", 200>

type ApiProbe<T> =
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

export type DoctorResponse = {
  api: {
    health: ApiProbe<HealthResponse>
    ready: ApiProbe<ReadinessResponse>
  }
  harness: HarnessDoctorReport
}

export type ApiKeyCreateOptions = CommandOptions & {
  configId: string
  expiresIn?: number
  metadata?: unknown
  name: string
  organizationId?: string
  permissions?: ApiPermissionSet
  userId: string
}

export type ApiKeyListOptions = CommandOptions & {
  configId?: string
  limit?: number
  offset?: number
  organizationId?: string
  userId?: string
}

export type ApiKeyRevokeOptions = CommandOptions & {
  configId?: string
  keyId: string
  userId: string
}

export type ApiKeyContextOptions = CommandOptions & {
  key?: string
}

export type WorkspaceListOptions = CommandOptions & OperationQuery<"listWorkspaces">

export type WorkspaceCreateOptions = CommandOptions & OperationRequestBody<"createWorkspace">

export type WorkspaceGetOptions = CommandOptions & OperationPathParams<"getWorkspace">

export type WorkspaceUpdateOptions = CommandOptions & {
  clearDescription?: boolean
} & OperationPathParams<"updateWorkspace"> &
  OperationRequestBody<"updateWorkspace">

export type WorkspaceDeleteOptions = CommandOptions & OperationPathParams<"deleteWorkspace">

export function runHealth(options: CommandOptions = {}): Promise<CliResult<HealthResponse>> {
  return Effect.runPromise(runHealthEffect(options))
}

const runHealthEffect = Effect.fn("cli.commands.health")(function* (options: CommandOptions = {}) {
  return yield* runApiCommandEffect<HealthResponse>("health", "/health", options)
})

export function runReady(options: CommandOptions = {}): Promise<CliResult<ReadinessResponse>> {
  return Effect.runPromise(runReadyEffect(options))
}

const runReadyEffect = Effect.fn("cli.commands.ready")(function* (options: CommandOptions = {}) {
  return yield* runApiCommandEffect<ReadinessResponse>("ready", "/ready", options)
})

export function runIdentity(options: CommandOptions = {}): Promise<CliResult<IdentityResponse>> {
  return Effect.runPromise(runIdentityEffect(options))
}

const runIdentityEffect = Effect.fn("cli.commands.identity")(function* (
  options: CommandOptions = {}
) {
  return yield* runApiCommandEffect<IdentityResponse>("identity", "/identity", options)
})

export function runDoctor(options: CommandOptions = {}): Promise<CliResult<DoctorResponse>> {
  return Effect.runPromise(runDoctorEffect(options))
}

const runDoctorEffect = Effect.fn("cli.commands.doctor")(function* (options: CommandOptions = {}) {
  return yield* Effect.match(
    Effect.gen(function* () {
      const context = yield* resolveHarnessContextEffect({
        cwd: options.cwd ?? process.cwd(),
        env: options.env,
      })
      const harness = yield* createDoctorReportEffect(context)
      const health = yield* runApiProbeEffect<HealthResponse>("/health", options)
      const ready = yield* runApiProbeEffect<ReadinessResponse>("/ready", options)
      const data = {
        api: {
          health,
          ready,
        },
        harness,
      }
      const ok = harness.ok && health.ok && ready.ok

      if (!ok) {
        return failure({
          command: "doctor",
          data,
          error: {
            message: "Doctor checks failed.",
          },
        })
      }

      return success({
        command: "doctor",
        data,
      })
    }),
    {
      onFailure: (error): CliResult<DoctorResponse> => commandFailure("doctor", error),
      onSuccess: (result) => result,
    }
  )
})

export function runApiKeyCreate(
  options: ApiKeyCreateOptions
): Promise<CliResult<CreatedManagedApiKey>> {
  return Effect.runPromise(runApiKeyCreateEffect(options))
}

const runApiKeyCreateEffect = Effect.fn("cli.commands.apiKeys.create")(function* (
  options: ApiKeyCreateOptions
) {
  return yield* runApiKeyManagerCommandEffect("api-keys create", options, (manager) =>
    manager.createApiKey({
      configId: options.configId,
      expiresIn: options.expiresIn,
      metadata: options.metadata,
      name: options.name,
      organizationId: options.organizationId,
      permissions: options.permissions,
      userId: options.userId,
    })
  )
})

export function runApiKeyList(
  options: ApiKeyListOptions = {}
): Promise<CliResult<ManagedApiKeyList>> {
  return Effect.runPromise(runApiKeyListEffect(options))
}

const runApiKeyListEffect = Effect.fn("cli.commands.apiKeys.list")(function* (
  options: ApiKeyListOptions = {}
) {
  return yield* runApiKeyManagerCommandEffect("api-keys list", options, (manager) =>
    manager.listApiKeys({
      configId: options.configId,
      limit: options.limit,
      offset: options.offset,
      organizationId: options.organizationId,
      userId: options.userId,
    })
  )
})

export function runApiKeyRevoke(options: ApiKeyRevokeOptions): Promise<CliResult<ManagedApiKey>> {
  return Effect.runPromise(runApiKeyRevokeEffect(options))
}

const runApiKeyRevokeEffect = Effect.fn("cli.commands.apiKeys.revoke")(function* (
  options: ApiKeyRevokeOptions
) {
  return yield* runApiKeyManagerCommandEffect("api-keys revoke", options, (manager) =>
    manager.revokeApiKey({
      configId: options.configId,
      keyId: options.keyId,
      userId: options.userId,
    })
  )
})

export function runApiKeyContext(
  options: ApiKeyContextOptions = {}
): Promise<CliResult<ApiKeyContextResponse>> {
  return Effect.runPromise(runApiKeyContextEffect(options))
}

const runApiKeyContextEffect = Effect.fn("cli.commands.apiKeys.context")(function* (
  options: ApiKeyContextOptions = {}
) {
  const apiKey = options.key ?? options.apiKey

  if (!apiKey) {
    return failure<ApiKeyContextResponse>({
      command: "api-keys context",
      error: {
        message: "API key is required. Pass --key or --api-key.",
      },
    })
  }

  return yield* runApiCommandEffect<ApiKeyContextResponse>(
    "api-keys context",
    "/identity/api-key/context",
    {
      ...options,
      apiKey,
    }
  )
})

export function runWorkspaceList(
  options: WorkspaceListOptions = {}
): Promise<CliResult<WorkspaceListResponse>> {
  return Effect.runPromise(runWorkspaceListEffect(options))
}

const runWorkspaceListEffect = Effect.fn("cli.commands.workspaces.list")(function* (
  options: WorkspaceListOptions = {}
) {
  return yield* runApiCommandEffect<WorkspaceListResponse>(
    "workspaces list",
    buildWorkspacesPath(options),
    options
  )
})

export function runWorkspaceCreate(
  options: WorkspaceCreateOptions
): Promise<CliResult<WorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceCreateEffect(options))
}

const runWorkspaceCreateEffect = Effect.fn("cli.commands.workspaces.create")(function* (
  options: WorkspaceCreateOptions
) {
  return yield* runApiCommandEffect<WorkspaceResponse>(
    "workspaces create",
    "/workspaces",
    options,
    {
      body: {
        description: options.description,
        name: options.name,
        organizationId: options.organizationId,
        slug: options.slug,
      },
      method: "POST",
    }
  )
})

export function runWorkspaceGet(
  options: WorkspaceGetOptions
): Promise<CliResult<WorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceGetEffect(options))
}

const runWorkspaceGetEffect = Effect.fn("cli.commands.workspaces.get")(function* (
  options: WorkspaceGetOptions
) {
  return yield* runApiCommandEffect<WorkspaceResponse>(
    "workspaces get",
    buildWorkspacePath(options.workspaceId),
    options
  )
})

export function runWorkspaceUpdate(
  options: WorkspaceUpdateOptions
): Promise<CliResult<WorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceUpdateEffect(options))
}

const runWorkspaceUpdateEffect = Effect.fn("cli.commands.workspaces.update")(function* (
  options: WorkspaceUpdateOptions
) {
  const values = buildWorkspaceUpdateBody(options)

  if (!values.ok) {
    return failure<WorkspaceResponse>({
      command: "workspaces update",
      error: {
        message: values.error,
      },
    })
  }

  return yield* runApiCommandEffect<WorkspaceResponse>(
    "workspaces update",
    buildWorkspacePath(options.workspaceId),
    options,
    {
      body: values.body,
      method: "PATCH",
    }
  )
})

export function runWorkspaceDelete(
  options: WorkspaceDeleteOptions
): Promise<CliResult<DeleteWorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceDeleteEffect(options))
}

const runWorkspaceDeleteEffect = Effect.fn("cli.commands.workspaces.delete")(function* (
  options: WorkspaceDeleteOptions
) {
  return yield* runApiCommandEffect<DeleteWorkspaceResponse>(
    "workspaces delete",
    buildWorkspacePath(options.workspaceId),
    options,
    {
      method: "DELETE",
    }
  )
})

type ApiRequestOptions =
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

const runApiCommandEffect = Effect.fn("cli.commands.runApiCommand")(function* <T>(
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

const runApiProbeEffect = Effect.fn("cli.commands.runApiProbe")(function* <T>(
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

const runApiKeyManagerCommandEffect = Effect.fn("cli.commands.runApiKeyManagerCommand")(function* <
  T,
>(command: string, options: CommandOptions, action: (manager: ApiKeyManager) => Promise<T>) {
  return yield* Effect.match(
    Effect.gen(function* () {
      const manager = yield* resolveApiKeyManagerEffect(options)

      return yield* Effect.tryPromise({
        try: () => action(manager),
        catch: (cause) => cause,
      })
    }),
    {
      onFailure: (error): CliResult<T> => commandFailure(command, error),
      onSuccess: (data): CliResult<T> =>
        success({
          command,
          data,
        }),
    }
  )
})

const resolveApiKeyManagerEffect = Effect.fn("cli.commands.resolveApiKeyManager")(function* (
  options: CommandOptions
) {
  if (options.apiKeyManager) {
    return options.apiKeyManager
  }

  const authServer = yield* Effect.tryPromise({
    try: () => import("@repo/auth/server"),
    catch: (cause) => cause,
  })

  return {
    createApiKey: authServer.createManagedApiKey,
    listApiKeys: authServer.listManagedApiKeys,
    revokeApiKey: authServer.revokeManagedApiKey,
  }
})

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
    case "DELETE":
      return yield* client.deleteJsonEffect<T>(path)
    case "PATCH":
      return yield* client.patchJsonEffect<T>(path, request.body)
    case "POST":
      return yield* client.postJsonEffect<T>(path, request.body)
    default:
      return yield* client.getJsonEffect<T>(path)
  }
})

function commandFailure<T>(command: string, error: unknown): CliFailure<T> {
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

function readErrorBody(error: unknown): unknown | undefined {
  if (!isRecord(error) || !("body" in error)) {
    return undefined
  }

  return error.body
}

function readErrorMessage(error: unknown, body: unknown): string {
  const bodyMessage = readStringProperty(body, "message")

  if (bodyMessage) {
    return bodyMessage
  }

  const bodyError = readStringProperty(body, "error")

  if (bodyError) {
    return bodyError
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

function buildWorkspacePath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}`
}

function buildWorkspacesPath(options: WorkspaceListOptions): string {
  const query = new URLSearchParams()

  if (options.organizationId) {
    query.set("organizationId", options.organizationId)
  }

  const suffix = query.toString()

  return suffix ? `/workspaces?${suffix}` : "/workspaces"
}

function buildWorkspaceUpdateBody(options: WorkspaceUpdateOptions):
  | {
      body: {
        description?: string | null
        name?: string
        slug?: string
      }
      ok: true
    }
  | {
      error: string
      ok: false
    } {
  if (options.description !== undefined && options.clearDescription) {
    return {
      error: "Pass either --description or --clear-description, not both.",
      ok: false,
    }
  }

  const body: {
    description?: string | null
    name?: string
    slug?: string
  } = {}

  if (options.name !== undefined) {
    body.name = options.name
  }

  if (options.slug !== undefined) {
    body.slug = options.slug
  }

  if (options.clearDescription) {
    body.description = null
  } else if (options.description !== undefined) {
    body.description = options.description
  }

  if (Object.keys(body).length === 0) {
    return {
      error: "Pass at least one workspace field to update.",
      ok: false,
    }
  }

  return {
    body,
    ok: true,
  }
}
