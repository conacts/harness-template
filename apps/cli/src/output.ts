export type CliSuccess<T = unknown> = {
  command: string
  data: T
  ok: true
  status?: number
  target?: string
}

export type CliFailure<T = unknown> = {
  command: string
  data?: T
  error: {
    body?: unknown
    code?: string
    message: string
  }
  ok: false
  status?: number
  target?: string
}

export type CliResult<T = unknown> = CliFailure<T> | CliSuccess<T>

export function success<T>(input: {
  command: string
  data: T
  status?: number
  target?: string
}): CliSuccess<T> {
  return {
    command: input.command,
    data: input.data,
    ok: true,
    status: input.status,
    target: input.target,
  }
}

export function failure<T = unknown>(input: {
  command: string
  data?: T
  error: CliFailure["error"]
  status?: number
  target?: string
}): CliFailure<T> {
  return {
    command: input.command,
    data: input.data,
    error: input.error,
    ok: false,
    status: input.status,
    target: input.target,
  }
}

export function formatCliResult(result: CliResult): string {
  return JSON.stringify(result, null, 2)
}

export function exitCodeForResult(result: CliResult): number {
  return result.ok ? 0 : 1
}
