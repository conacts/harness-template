import { createDoctorReport, resolveHarnessContext, type HarnessDoctorReport } from "@repo/harness"
import type { ApiPermissionSet } from "@repo/auth"
import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import type { CreatedManagedApiKey, ManagedApiKey, ManagedApiKeyList } from "@repo/auth/server"
import { Result, type Result as ResultType } from "better-result"

import { createApiClient, type ApiClientResponse, type FetchLike } from "./api-client.js"
import { createCliEnv, resolveApiBaseUrl } from "./env.js"
import { ApiRequestConfigError, type ApiCommandError } from "./errors.js"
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

export type ProjectResponse = OperationResponse<"getProject", 200>

export type ProjectListResponse = OperationResponse<"listProjects", 200>

export type DeleteProjectResponse = OperationResponse<"deleteProject", 200>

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

export type ProjectListOptions = CommandOptions & OperationQuery<"listProjects">

export type ProjectCreateOptions = CommandOptions & OperationRequestBody<"createProject">

export type ProjectGetOptions = CommandOptions & OperationPathParams<"getProject">

export type ProjectUpdateOptions = CommandOptions & {
  clearDescription?: boolean
} & OperationPathParams<"updateProject"> &
  OperationRequestBody<"updateProject">

export type ProjectDeleteOptions = CommandOptions & OperationPathParams<"deleteProject">

export async function runHealth(options: CommandOptions = {}): Promise<CliResult<HealthResponse>> {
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

export async function runDoctor(options: CommandOptions = {}): Promise<CliResult<DoctorResponse>> {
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
): Promise<CliResult<ApiKeyContextResponse>> {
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

export async function runProjectList(
  options: ProjectListOptions = {}
): Promise<CliResult<ProjectListResponse>> {
  return runApiCommand("projects list", buildProjectsPath(options), options)
}

export async function runProjectCreate(
  options: ProjectCreateOptions
): Promise<CliResult<ProjectResponse>> {
  return runApiCommand("projects create", "/projects", options, {
    body: {
      description: options.description,
      name: options.name,
      organizationId: options.organizationId,
      slug: options.slug,
    },
    method: "POST",
  })
}

export async function runProjectGet(
  options: ProjectGetOptions
): Promise<CliResult<ProjectResponse>> {
  return runApiCommand("projects get", buildProjectPath(options.projectId), options)
}

export async function runProjectUpdate(
  options: ProjectUpdateOptions
): Promise<CliResult<ProjectResponse>> {
  const values = buildProjectUpdateBody(options)

  if (!values.ok) {
    return failure({
      command: "projects update",
      error: {
        message: values.error,
      },
    })
  }

  return runApiCommand("projects update", buildProjectPath(options.projectId), options, {
    body: values.body,
    method: "PATCH",
  })
}

export async function runProjectDelete(
  options: ProjectDeleteOptions
): Promise<CliResult<DeleteProjectResponse>> {
  return runApiCommand("projects delete", buildProjectPath(options.projectId), options, {
    method: "DELETE",
  })
}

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

async function runApiCommand<T>(
  command: string,
  path: string,
  options: CommandOptions,
  request: ApiRequestOptions = {
    method: "GET",
  }
): Promise<CliResult<T>> {
  const response = await requestApi<T>(path, options, request)

  if (Result.isError(response)) {
    return commandFailure(command, response.error)
  }

  return success({
    command,
    data: response.value.data,
    status: response.value.status,
    target: response.value.target,
  })
}

async function runApiProbe<T>(path: string, options: CommandOptions): Promise<ApiProbe<T>> {
  const response = await requestApi<T>(path, options)

  if (Result.isError(response)) {
    const result = commandFailure<T>("probe", response.error)

    return {
      error: result.error,
      ok: false,
      status: result.status,
      target: result.target,
    }
  }

  return {
    data: response.value.data,
    ok: true,
    status: response.value.status,
    target: response.value.target,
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

async function resolveApiKeyManager(options: CommandOptions): Promise<ApiKeyManager> {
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
  options: CommandOptions,
  request: ApiRequestOptions = {
    method: "GET",
  }
): Promise<ResultType<ApiClientResponse<T>, ApiCommandError>> {
  const clientResult = Result.try({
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

  if (Result.isError(clientResult)) {
    return Result.err(clientResult.error)
  }

  const client = clientResult.value

  switch (request.method) {
    case "DELETE":
      return client.deleteJson<T>(path)
    case "PATCH":
      return client.patchJson<T>(path, request.body)
    case "POST":
      return client.postJson<T>(path, request.body)
    default:
      return client.getJson<T>(path)
  }
}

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
  if (!error || typeof error !== "object" || !("body" in error)) {
    return undefined
  }

  return (error as { body?: unknown }).body
}

function readErrorMessage(error: unknown, body: unknown): string {
  if (body && typeof body === "object" && "message" in body && typeof body.message === "string") {
    return body.message
  }

  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
    return body.error
  }

  return error instanceof Error ? error.message : String(error)
}

function readErrorCode(error: unknown, body?: unknown): string | undefined {
  if (body && typeof body === "object" && "code" in body && typeof body.code === "string") {
    return body.code
  }

  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    return error.code
  }

  return undefined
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

function readErrorTarget(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("target" in error)) {
    return undefined
  }

  return typeof error.target === "string" ? error.target : undefined
}

function buildProjectPath(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}`
}

function buildProjectsPath(options: ProjectListOptions): string {
  const query = new URLSearchParams()

  if (options.organizationId) {
    query.set("organizationId", options.organizationId)
  }

  const suffix = query.toString()

  return suffix ? `/projects?${suffix}` : "/projects"
}

function buildProjectUpdateBody(options: ProjectUpdateOptions):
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
      error: "Pass at least one project field to update.",
      ok: false,
    }
  }

  return {
    body,
    ok: true,
  }
}
