import {
  createDoctorReport,
  resolveHarnessContext,
  type HarnessDoctorReport,
} from "@repo/harness"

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
  apiUrl?: string
  cwd?: string
  direct?: boolean
  env?: NodeJS.ProcessEnv
  fetch?: FetchLike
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
