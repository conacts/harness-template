import { describe, expect, it } from "vitest"

import {
  AGENT_BROWSER_BINARY,
  AGENT_BROWSER_VERSION,
  BrowserCommandError,
  executeBoundedCommand,
  parseAgentBrowserCommandOutput,
  preflightAgentBrowser,
} from "./agent-browser-driver"

describe("agent-browser driver diagnostics", () => {
  it("preflights the exact repository-managed binary and supported version", async () => {
    const requests: unknown[] = []
    const result = await preflightAgentBrowser(async (request) => {
      requests.push(request)
      return `agent-browser ${AGENT_BROWSER_VERSION}\n`
    })

    expect(result).toEqual({ binary: AGENT_BROWSER_BINARY, version: "0.33.2" })
    expect(AGENT_BROWSER_BINARY).toMatch(
      /apps\/app\/node_modules\/agent-browser\/bin\/agent-browser-/
    )
    expect(requests).toEqual([{ args: ["--version"], command: "version", timeoutMs: 10_000 }])
  })

  it("rejects a version mismatch without echoing arbitrary tool output", async () => {
    const secret = "version-output-secret"
    const error = await captureRejectedError(() =>
      preflightAgentBrowser(async () => `agent-browser 0.24.1 ${secret}`)
    )

    expect(error).toBeInstanceOf(BrowserCommandError)
    expect(requireBrowserCommandError(error).details).toEqual({
      category: "tool-version",
      command: "version",
      expectedVersion: "0.33.2",
      observedVersion: "0.24.1",
    })
    expect(String(error)).not.toContain(secret)
  })

  it("preserves preflight launch metadata under the tool-version category", async () => {
    const error = await captureRejectedError(() =>
      preflightAgentBrowser(async () => {
        throw new BrowserCommandError({
          category: "launcher-service",
          command: "version",
          exitCode: 127,
        })
      })
    )

    expect(error).toBeInstanceOf(BrowserCommandError)
    expect(requireBrowserCommandError(error).details).toEqual({
      category: "tool-version",
      command: "version",
      exitCode: 127,
    })
  })

  it("returns successful JSON command results", () => {
    expect(
      parseAgentBrowserCommandOutput(
        JSON.stringify({ data: { result: 201 }, error: null, success: true }),
        ["eval"]
      )
    ).toBe(201)
  })

  it.each([
    ["find", "element is not actionable", "locator-actionability"],
    ["open", "profile SingletonLock is already in use", "stale-session-profile-lock"],
    ["errors", "page error", "page-framework"],
    ["open", "operation timed out", "command-timeout"],
    ["open", "browser service exited", "launcher-service"],
    ["click", "browser service exited", "launcher-service"],
  ] as const)("classifies %s failures as %s", (command, output, category) => {
    const error = captureThrownError(() =>
      parseAgentBrowserCommandOutput(JSON.stringify({ data: {}, error: output, success: false }), [
        command,
      ])
    )

    expect(error).toBeInstanceOf(BrowserCommandError)
    expect(requireBrowserCommandError(error).details.category).toBe(category)
  })

  it("redacts malformed and valid failure payloads", () => {
    const secret = "browser-error-secret"
    const malformedError = captureThrownError(() =>
      parseAgentBrowserCommandOutput(`${secret} invalid-json`, ["cookies"])
    )
    const validError = captureThrownError(() =>
      parseAgentBrowserCommandOutput(
        JSON.stringify({ data: {}, error: `provider failed with ${secret}`, success: false }),
        ["eval"]
      )
    )

    expect(String(malformedError)).not.toContain(secret)
    expect(String(validError)).not.toContain(secret)
  })

  it("kills an over-deadline command and emits only safe timeout metadata", async () => {
    const secret = "timed-command-secret"
    const startedAt = Date.now()
    const error = await captureRejectedError(() =>
      executeBoundedCommand(
        process.execPath,
        ["-e", `process.stdout.write(${JSON.stringify(secret)}); setInterval(() => {}, 1000)`],
        { command: "open", timeoutMs: 50 }
      )
    )

    expect(Date.now() - startedAt).toBeLessThan(2_000)
    expect(error).toBeInstanceOf(BrowserCommandError)
    expect(requireBrowserCommandError(error).details).toMatchObject({
      category: "command-timeout",
      command: "open",
      timeoutMs: 50,
    })
    expect(String(error)).not.toContain(secret)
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

async function captureRejectedError(operation: () => Promise<unknown>): Promise<unknown> {
  try {
    await operation()
  } catch (error) {
    return error
  }

  throw new Error("Expected operation to reject.")
}

function requireBrowserCommandError(error: unknown): BrowserCommandError {
  if (!(error instanceof BrowserCommandError)) {
    throw new Error("Expected a BrowserCommandError.")
  }

  return error
}
