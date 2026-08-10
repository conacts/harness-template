import { describe, expect, it } from "vitest"

import { BrowserCommandError } from "../test-support/agent-browser-driver"
import {
  E2eConfigurationError,
  E2eLauncherServiceError,
  formatE2eRunnerFailure,
  readRequiredE2eEnv,
  readRequiredE2ePort,
  readRequiredE2eUrl,
} from "./runner-diagnostics"

describe("e2e runner diagnostics", () => {
  it("preserves browser categories separately from launcher failures", () => {
    expect(
      formatE2eRunnerFailure(
        new BrowserCommandError({ category: "tool-version", command: "version" })
      )
    ).toBe('{"error":"BrowserCommandError","category":"tool-version","command":"version"}')
    expect(
      formatE2eRunnerFailure(
        new E2eLauncherServiceError({
          category: "launcher-service",
          operation: "service-readiness",
          service: "App",
          timeoutMs: 60_000,
        })
      )
    ).toBe(
      '{"error":"E2eLauncherServiceError","category":"launcher-service","operation":"service-readiness","service":"App","timeoutMs":60000}'
    )
  })

  it("redacts unknown launcher exceptions", () => {
    const secret = "launcher-secret"

    expect(formatE2eRunnerFailure(new Error(secret))).toBe(
      '{"category":"launcher-service","error":"E2eLauncherServiceError","operation":"runner"}'
    )
  })

  it("preserves actionable missing configuration without exposing values", () => {
    const error = captureThrownError(() => readRequiredE2eEnv(undefined, "HARNESS_APP_URL"))

    expect(error).toBeInstanceOf(E2eConfigurationError)
    expect(formatE2eRunnerFailure(error)).toBe(
      '{"error":"E2eConfigurationError","category":"configuration","operation":"environment-preflight","remediation":"pnpm runtime:setup","problem":"missing","variable":"HARNESS_APP_URL"}'
    )
  })

  it("reports malformed URLs without echoing their secret-bearing value", () => {
    const secret = "malformed-secret"
    const error = captureThrownError(() =>
      readRequiredE2eUrl(`not-a-url?token=${secret}`, "HARNESS_API_URL")
    )
    const output = formatE2eRunnerFailure(error)

    expect(output).toBe(
      '{"error":"E2eConfigurationError","category":"configuration","operation":"environment-preflight","remediation":"pnpm runtime:setup","problem":"invalid-url","variable":"HARNESS_API_URL"}'
    )
    expect(output).not.toContain(secret)
  })

  it("keeps malformed ports in the configuration category", () => {
    const error = captureThrownError(() => readRequiredE2ePort("70000", "HARNESS_APP_PORT"))

    expect(formatE2eRunnerFailure(error)).toBe(
      '{"error":"E2eConfigurationError","category":"configuration","operation":"environment-preflight","remediation":"pnpm runtime:setup","problem":"invalid-port","variable":"HARNESS_APP_PORT"}'
    )
  })
})

function captureThrownError(operation: () => unknown): unknown {
  try {
    operation()
  } catch (error) {
    return error
  }

  throw new Error("Expected operation to throw.")
}
