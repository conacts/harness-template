export interface RuntimeFreeEntrypointFailure {
  readonly code: string
  readonly condition: string | null
  readonly dependency: string | null
  readonly environment: string | null
  readonly entrypoint: string | null
  readonly message: string
  readonly mode: string | null
  readonly package: string | null
  readonly workspace: string | null
}

export interface RuntimeFreeEntrypointReport {
  readonly exceptions: readonly {
    readonly dependency: string
    readonly entrypoint: string
    readonly issue: string
    readonly package: string
    readonly reason: string
    readonly workspace: string
  }[]
  readonly failures: readonly RuntimeFreeEntrypointFailure[]
  readonly probes: number
  readonly trackedExceptions: number
}

export function checkRuntimeFreeEntrypoints(options: {
  readonly probeTimeoutMs?: number
  readonly root: string
}): RuntimeFreeEntrypointReport
