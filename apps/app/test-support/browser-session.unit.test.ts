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

    expect(() => parseAgentBrowserCommandOutput(`${secret} invalid-json`, ["cookies"])).toThrow(
      "Browser cookies command failed. Browser command output is redacted."
    )

    try {
      parseAgentBrowserCommandOutput(`${secret} invalid-json`, ["cookies"])
    } catch (error) {
      expect(String(error)).not.toContain(secret)
    }
  })

  it("redacts valid browser failure payloads", () => {
    const secret = "browser-error-secret-that-must-not-leak"
    const output = JSON.stringify({
      data: {},
      error: `provider failed with ${secret}`,
      success: false,
    })

    expect(() => parseAgentBrowserCommandOutput(output, ["eval"])).toThrow(
      "Browser eval command failed. Browser command output is redacted."
    )

    try {
      parseAgentBrowserCommandOutput(output, ["eval"])
    } catch (error) {
      expect(String(error)).not.toContain(secret)
    }
  })

  it("redacts executor failures", async () => {
    const secret = "executor-secret-that-must-not-leak"
    const browser = createBrowserSession(env, "redaction-test", {
      execute: async () => {
        throw new Error(secret)
      },
    })

    await expect(browser.open("/")).rejects.toThrow(
      "Browser open command failed. Browser command output is redacted."
    )

    try {
      await browser.open("/")
    } catch (error) {
      expect(String(error)).not.toContain(secret)
    }
  })
})
