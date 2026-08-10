import { describe, expect, it } from "vitest"

import { createBrowserSession, parseAgentBrowserCommandOutput } from "./browser-session"

const env = {
  HARNESS_API_URL: "https://api.browser-test.localhost",
  HARNESS_APP_URL: "https://app.browser-test.localhost",
  HARNESS_BROWSER_PROFILE: "/tmp/browser-test-profile",
}

describe("browser session diagnostics", () => {
  it("scopes app and API cookies to their requested origins", async () => {
    const calls: string[][] = []
    const browser = createBrowserSession(env, "cookie-scope-test", {
      execute: async (args) => {
        calls.push([...args])
        return JSON.stringify({ data: {}, error: null, success: true })
      },
    })

    await browser.setCookie("session_token=app-secret")
    await browser.setApiCookie("session_token=api-secret")

    expect(calls.map((call) => call.slice(-8))).toEqual([
      [
        "session_token",
        "app-secret",
        "--url",
        env.HARNESS_APP_URL,
        "--httpOnly",
        "--secure",
        "--sameSite",
        "Lax",
      ],
      [
        "session_token",
        "api-secret",
        "--url",
        env.HARNESS_API_URL,
        "--httpOnly",
        "--secure",
        "--sameSite",
        "Lax",
      ],
    ])
  })

  it("allows app and API cookies on canonical HTTP origins", async () => {
    const httpEnv = {
      ...env,
      HARNESS_API_URL: "http://api.browser-test.localhost:1815",
      HARNESS_APP_URL: "http://app.browser-test.localhost:1815",
    }
    const calls: string[][] = []
    const browser = createBrowserSession(httpEnv, "http-cookie-scope-test", {
      execute: async (args) => {
        calls.push([...args])
        return JSON.stringify({ data: {}, error: null, success: true })
      },
    })

    await browser.setCookie("session_token=app-secret")
    await browser.setApiCookie("session_token=api-secret")

    expect(calls.map((call) => call.slice(-7))).toEqual([
      [
        "session_token",
        "app-secret",
        "--url",
        httpEnv.HARNESS_APP_URL,
        "--httpOnly",
        "--sameSite",
        "Lax",
      ],
      [
        "session_token",
        "api-secret",
        "--url",
        httpEnv.HARNESS_API_URL,
        "--httpOnly",
        "--sameSite",
        "Lax",
      ],
    ])
    expect(calls.every((call) => !call.includes("--secure"))).toBe(true)
  })

  it("scopes navigation headers to the opened app origin", async () => {
    const calls: string[][] = []
    const browser = createBrowserSession(env, "header-setup-test", {
      execute: async (args) => {
        calls.push([...args])
        return JSON.stringify({ data: {}, error: null, success: true })
      },
    })

    await browser.openWithHeaders("/settings", { "Next-Test-Data": "fixture" })

    expect(calls[0]?.slice(6)).toEqual([
      "open",
      `${env.HARNESS_APP_URL}/settings`,
      "--headers",
      '{"Next-Test-Data":"fixture"}',
    ])
  })

  it("clicks an exact radio menu item through its accessible role", async () => {
    const calls: string[][] = []
    const browser = createBrowserSession(env, "radio-menu-click-test", {
      execute: async (args) => {
        calls.push([...args])
        return JSON.stringify({ data: {}, error: null, success: true })
      },
    })

    await browser.clickRadioMenuItem("Harness Reference Organization")

    expect(calls).toHaveLength(1)
    expect(calls[0]?.slice(6)).toEqual([
      "find",
      "role",
      "menuitemradio",
      "click",
      "--name",
      "Harness Reference Organization",
      "--exact",
    ])
  })

  it("returns successful command results", () => {
    expect(
      parseAgentBrowserCommandOutput(
        JSON.stringify({ data: { result: 201 }, error: null, success: true }),
        ["eval"]
      )
    ).toBe(201)
  })

  it("redacts malformed command output", () => {
    const secret = "session-secret-that-must-not-leak"
    const error = captureThrownError(() =>
      parseAgentBrowserCommandOutput(`${secret} invalid-json`, ["cookies"])
    )

    expect(error).toEqual(
      new Error("Browser cookies command failed. Browser command output is redacted.")
    )
    expect(String(error)).not.toContain(secret)
  })

  it("redacts valid browser failure payloads", () => {
    const secret = "browser-error-secret-that-must-not-leak"
    const output = JSON.stringify({
      data: {},
      error: `provider failed with ${secret}`,
      success: false,
    })

    const error = captureThrownError(() => parseAgentBrowserCommandOutput(output, ["eval"]))

    expect(error).toEqual(
      new Error("Browser eval command failed. Browser command output is redacted.")
    )
    expect(String(error)).not.toContain(secret)
  })

  it("redacts executor failures", async () => {
    const secret = "executor-secret-that-must-not-leak"
    const browser = createBrowserSession(env, "redaction-test", {
      execute: async () => {
        throw new Error(secret)
      },
    })

    const error = await captureRejectedError(() => browser.open("/"))

    expect(error).toEqual(
      new Error("Browser open command failed. Browser command output is redacted.")
    )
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
