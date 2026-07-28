import type { OperationResponse } from "@repo/api-client"
import type { ApiPermissionSet } from "@repo/auth"
import type { CreatedManagedApiKey, ManagedApiKey, ManagedApiKeyList } from "@repo/auth/server"
import { Effect } from "effect"

import { failure, success, type CliResult } from "../output.js"
import {
  commandFailure,
  type ApiKeyManager,
  type CommandOptions,
  runApiCommandEffect,
} from "./shared.js"

export type ApiKeyContextResponse = OperationResponse<"getApiKeyContext", 200>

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
  configId: string
  keyId: string
  userId: string
}

export type ApiKeyContextOptions = CommandOptions & {
  key?: string
}

export function runApiKeyCreate(
  options: ApiKeyCreateOptions
): Promise<CliResult<CreatedManagedApiKey>> {
  return Effect.runPromise(runApiKeyCreateEffect(options))
}

export function runApiKeyList(
  options: ApiKeyListOptions = {}
): Promise<CliResult<ManagedApiKeyList>> {
  return Effect.runPromise(runApiKeyListEffect(options))
}

export function runApiKeyRevoke(options: ApiKeyRevokeOptions): Promise<CliResult<ManagedApiKey>> {
  return Effect.runPromise(runApiKeyRevokeEffect(options))
}

export function runApiKeyContext(
  options: ApiKeyContextOptions = {}
): Promise<CliResult<ApiKeyContextResponse>> {
  return Effect.runPromise(runApiKeyContextEffect(options))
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

const runApiKeyContextEffect = Effect.fn("cli.commands.apiKeys.context")(function* (
  options: ApiKeyContextOptions = {}
) {
  const apiKey = options.key ?? options.apiKey

  if (apiKey === undefined || apiKey.length === 0) {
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
