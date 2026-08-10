import { describe, expect, it } from "vitest"

import { BrowserCommandError } from "../test-support/agent-browser-driver"
import { E2eLauncherServiceError, formatE2eRunnerFailure } from "./runner-diagnostics"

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
})
