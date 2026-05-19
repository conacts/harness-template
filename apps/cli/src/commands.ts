import {
  createDoctorReport,
  resolveHarnessContext,
  type HarnessDoctorReport,
} from "@repo/harness"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import type {
  CreatedManagedApiKey,
  ManagedApiKey,
  ManagedApiKeyList,
} from "@repo/auth/server"

import {
  ApiRequestError,
  createApiClient,
  type ApiClientResponse,
  type FetchLike,
} from "./api-client.js"
import { createCliEnv, resolveApiBaseUrl } from "./env.js"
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

export type HealthResponse = {
  ok: true
  service: "api"
}

export type ReadinessResponse = {
  database: {
    error?: string
    ok: boolean
  }
  ok: boolean
}

export type IdentityResponse = {
  authBasePath: string
  module: "identity"
  provider: "better-auth"
  resources: string[]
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

export async function runHealth(
  options: CommandOptions = {}
): Promise<CliResult<HealthResponse>> {
  return runApiCommand("health", "/health", options)
}

export async function runReady(
  options: CommandOptions = {}
): Promise<CliResult<ReadinessResponse>> {
  return runApiCommand("ready", "/ready", options)
}

export async function runIdentity(
  options: CommandOptions = {}
): Promise<CliResult<IdentityResponse>> {
  return runApiCommand("identity", "/identity", options)
}

export async function runDoctor(
  options: CommandOptions = {}
): Promise<CliResult<DoctorResponse>> {
  const context = await resolveHarnessContext({
    cwd: options.cwd ?? process.cwd(),
    env: options.env,
  })
  const harness = await createDoctorReport(context)
  const [health, ready] = await Promise.all([
    runApiProbe<HealthResponse>("/health", options),
    runApiProbe<ReadinessResponse>("/ready", options),
  ])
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
}

export async function runApiKeyCreate(
  options: ApiKeyCreateOptions
): Promise<CliResult<CreatedManagedApiKey>> {
  return runApiKeyManagerCommand("api-keys create", options, (manager) =>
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
}

export async function runApiKeyList(
  options: ApiKeyListOptions = {}
): Promise<CliResult<ManagedApiKeyList>> {
  return runApiKeyManagerCommand("api-keys list", options, (manager) =>
    manager.listApiKeys({
      configId: options.configId,
      limit: options.limit,
      offset: options.offset,
      organizationId: options.organizationId,
      userId: options.userId,
    })
  )
}

export async function runApiKeyRevoke(
  options: ApiKeyRevokeOptions
): Promise<CliResult<ManagedApiKey>> {
  return runApiKeyManagerCommand("api-keys revoke", options, (manager) =>
    manager.revokeApiKey({
      configId: options.configId,
      keyId: options.keyId,
      userId: options.userId,
    })
  )
}

export async function runApiKeyContext(
  options: ApiKeyContextOptions = {}
): Promise<CliResult<ApiActorContext>> {
  const apiKey = options.key ?? options.apiKey

  if (!apiKey) {
    return failure({
      command: "api-keys context",
      error: {
        message: "API key is required. Pass --key or --api-key.",
      },
    })
  }

  return runApiCommand("api-keys context", "/identity/api-key/context", {
    ...options,
    apiKey,
  })
}

async function runApiCommand<T>(
  command: string,
  path: string,
  options: CommandOptions
): Promise<CliResult<T>> {
  try {
    const response = await requestApi<T>(path, options)

    return success({
      command,
      data: response.data,
      status: response.status,
      target: response.target,
    })
  } catch (error) {
    return apiFailure(command, error)
  }
}

async function runApiProbe<T>(
  path: string,
  options: CommandOptions
): Promise<ApiProbe<T>> {
  try {
    const response = await requestApi<T>(path, options)

    return {
      data: response.data,
      ok: true,
      status: response.status,
      target: response.target,
    }
  } catch (error) {
    const result = apiFailure<T>("probe", error)

    return {
      error: result.error,
      ok: false,
      status: result.status,
      target: result.target,
    }
  }
}

async function runApiKeyManagerCommand<T>(
  command: string,
  options: CommandOptions,
  action: (manager: ApiKeyManager) => Promise<T>
): Promise<CliResult<T>> {
  try {
    const manager = await resolveApiKeyManager(options)
    const data = await action(manager)

    return success({
      command,
      data,
    })
  } catch (error) {
    return commandFailure(command, error)
  }
}

async function resolveApiKeyManager(
  options: CommandOptions
): Promise<ApiKeyManager> {
  if (options.apiKeyManager) {
    return options.apiKeyManager
  }

  const authServer = await import("@repo/auth/server")

  return {
    createApiKey: authServer.createManagedApiKey,
    listApiKeys: authServer.listManagedApiKeys,
    revokeApiKey: authServer.revokeManagedApiKey,
  }
}

async function requestApi<T>(
  path: string,
  options: CommandOptions
): Promise<ApiClientResponse<T>> {
  const env = createCliEnv(options.env)
  const baseUrl = resolveApiBaseUrl({
    apiUrl: options.apiUrl,
    direct: options.direct,
    env,
  })
  const client = createApiClient({
    apiKey: options.apiKey,
    baseUrl,
    fetch: options.fetch,
  })

  return client.getJson<T>(path)
}

function apiFailure<T>(command: string, error: unknown): CliFailure<T> {
  if (error instanceof ApiRequestError) {
    return failure({
      command,
      error: {
        body: error.body,
        message: error.message,
      },
      status: error.status,
      target: error.target,
    })
  }

  return failure({
    command,
    error: {
      message: error instanceof Error ? error.message : String(error),
    },
  })
}

function commandFailure<T>(command: string, error: unknown): CliFailure<T> {
  if (error instanceof ApiRequestError) {
    return apiFailure(command, error)
  }

  const errorBody = readErrorBody(error)

  return failure({
    command,
    error: {
      body: errorBody,
      message: readErrorMessage(error, errorBody),
    },
    status: readErrorStatus(error),
  })
}

function readErrorBody(error: unknown): unknown | undefined {
  if (!error || typeof error !== "object" || !("body" in error)) {
    return undefined
  }

  return (error as { body?: unknown }).body
}

function readErrorMessage(error: unknown, body: unknown): string {
  if (
    body &&
    typeof body === "object" &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message
  }

  return error instanceof Error ? error.message : String(error)
}

function readErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") {
    return undefined
  }

  if ("statusCode" in error && typeof error.statusCode === "number") {
    return error.statusCode
  }

  if ("status" in error && typeof error.status === "number") {
    return error.status
  }

  return undefined
}
