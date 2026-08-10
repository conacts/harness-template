import { BrowserCommandError } from "../test-support/agent-browser-driver"

type LauncherServiceFailureDetails = {
  readonly category: "launcher-service"
  readonly exitCode?: number
  readonly operation: string
  readonly service?: string
  readonly signal?: string
  readonly timeoutMs?: number
}

export class E2eLauncherServiceError extends Error {
  readonly details: LauncherServiceFailureDetails

  constructor(details: LauncherServiceFailureDetails) {
    super(`E2E launcher failed: ${JSON.stringify(details)}`)
    this.name = "E2eLauncherServiceError"
    this.details = details
  }

  toJSON() {
    return { error: this.name, ...this.details }
  }
}

export function formatE2eRunnerFailure(error: unknown): string {
  if (error instanceof BrowserCommandError || error instanceof E2eLauncherServiceError) {
    return JSON.stringify(error.toJSON())
  }

  return JSON.stringify({
    category: "launcher-service",
    error: "E2eLauncherServiceError",
    operation: "runner",
  })
}
