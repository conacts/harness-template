import { describe, expect, it } from "vitest"

import { createBrowserSession, parseAgentBrowserCommandOutput } from "./browser-session"

const env = {
  HARNESS_API_URL: "https://api.browser-test.localhost",
  HARNESS_APP_URL: "https://app.browser-test.localhost",
  HARNESS_BROWSER_PROFILE: "/tmp/browser-test-profile",
}

describe("browser session diagnostics", () => {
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
