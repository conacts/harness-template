import { BrowserCommandError } from "../test-support/agent-browser-driver"
import type { E2eRunnerEnvironment } from "./env"

export type E2eConfigurationKey = keyof E2eRunnerEnvironment

type ConfigurationFailureDetails = {
  readonly category: "configuration"
  readonly operation: "environment-preflight"
  readonly problem: "invalid-port" | "invalid-url" | "missing"
  readonly remediation: "pnpm runtime:setup"
  readonly variable: E2eConfigurationKey
}

type LauncherServiceFailureDetails = {
  readonly category: "launcher-service"
  readonly exitCode?: number
  readonly operation: string
  readonly service?: string
  readonly signal?: string
  readonly timeoutMs?: number
}

export class E2eConfigurationError extends Error {
  readonly details: ConfigurationFailureDetails

  constructor(
    details: Omit<ConfigurationFailureDetails, "category" | "operation" | "remediation">
  ) {
    const completeDetails = {
      category: "configuration",
      operation: "environment-preflight",
      remediation: "pnpm runtime:setup",
      ...details,
    } as const
    super(`E2E configuration failed: ${JSON.stringify(completeDetails)}`)
    this.name = "E2eConfigurationError"
    this.details = completeDetails
  }

  toJSON() {
    return { error: this.name, ...this.details }
  }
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
  if (
    error instanceof BrowserCommandError ||
    error instanceof E2eConfigurationError ||
    error instanceof E2eLauncherServiceError
  ) {
    return JSON.stringify(error.toJSON())
  }

  return JSON.stringify({
    category: "launcher-service",
    error: "E2eLauncherServiceError",
    operation: "runner",
  })
}

export function readRequiredE2eEnv(
  value: string | undefined,
  variable: E2eConfigurationKey
): string {
  if (value === undefined || value.length === 0) {
    throw new E2eConfigurationError({ problem: "missing", variable })
  }

  return value
}

export function readRequiredE2eUrl(
  value: string | undefined,
  variable: E2eConfigurationKey
): string {
  const requiredValue = readRequiredE2eEnv(value, variable)

  try {
    const parsed = new URL(requiredValue)

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Unsupported URL protocol.")
    }

    return parsed.toString().replace(/\/$/, "")
  } catch {
    throw new E2eConfigurationError({ problem: "invalid-url", variable })
  }
}

export function readRequiredE2ePort(
  value: string | undefined,
  variable: E2eConfigurationKey
): string {
  const requiredValue = readRequiredE2eEnv(value, variable)
  const port = Number(requiredValue)

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new E2eConfigurationError({ problem: "invalid-port", variable })
  }

  return requiredValue
}
