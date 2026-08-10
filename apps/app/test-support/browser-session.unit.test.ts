import { describe, expect, it } from "vitest"

import {
  AGENT_BROWSER_CLEANUP_TIMEOUT_MS,
  AGENT_BROWSER_COMMAND_TIMEOUT_MS,
  BrowserCommandError,
  type AgentBrowserExecutionRequest,
} from "./agent-browser-driver"
import { createBrowserSession } from "./browser-session"

const env = {
  HARNESS_API_URL: "https://api.browser-test.localhost",
  HARNESS_APP_URL: "https://app.browser-test.localhost",
  HARNESS_BROWSER_PROFILE: "/tmp/browser-test-profile",
}

describe("browser session command contract", () => {
  it("isolates every command and pins the daemon idle timeout", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const browser = createBrowserSession(env, "isolation-test", {
      execute: recordSuccessfulCommands(calls),
    })

    await browser.clickButton("Save")

    expect(calls[0]).toMatchObject({
      command: "find",
      timeoutMs: AGENT_BROWSER_COMMAND_TIMEOUT_MS,
    })
    expect(calls[0]?.args.slice(0, 5)).toEqual([
      "--json",
      "--ignore-https-errors",
      "--profile",
      "/tmp/browser-test-profile/isolation-test",
      "--session",
    ])
    expect(calls[0]?.args[5]).toMatch(/^e2e-[a-f0-9]{16}$/)
    expect(calls[0]?.args.slice(6, 10)).toEqual([
      "--namespace",
      calls[0]?.args[5],
      "--idle-timeout",
      "1h",
    ])
  })

  it("uses native accessible locators for button, checkbox, menu, and label actions", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const browser = createBrowserSession(env, "locator-test", {
      execute: recordSuccessfulCommands(calls),
    })

    await browser.clickButton("Save account")
    await browser.checkCheckbox("I have copied this secret")
    await browser.clickRadioMenuItem("Harness Reference Organization")
    await browser.fill("Email", "member@example.test")
    await browser.waitForHeading("Harness Reference Organization")

    expect(calls.map(readActionArgs)).toEqual([
      ["find", "role", "button", "click", "--name", "Save account", "--exact"],
      ["find", "role", "checkbox", "check", "--name", "I have copied this secret", "--exact"],
      [
        "find",
        "role",
        "menuitemradio",
        "click",
        "--name",
        "Harness Reference Organization",
        "--exact",
      ],
      ["find", "label", "Email", "fill", "member@example.test", "--exact"],
      ["find", "role", "heading", "text", "--name", "Harness Reference Organization", "--exact"],
    ])
    expect(calls.flatMap((call) => call.args)).not.toContain("eval")
  })

  it("waits for network idle after navigation instead of a fixed sleep", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const browser = createBrowserSession(env, "navigation-test", {
      execute: recordSuccessfulCommands(calls),
    })

    await browser.openWithHeaders("/settings", { "Next-Test-Data": "fixture" })

    expect(calls.map(readActionArgs)).toEqual([
      ["open", `${env.HARNESS_APP_URL}/settings`, "--headers", '{"Next-Test-Data":"fixture"}'],
      ["wait", "--load", "networkidle"],
    ])
  })

  it("scopes app and API cookies to their requested origins", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const browser = createBrowserSession(env, "cookie-test", {
      execute: recordSuccessfulCommands(calls),
    })

    await browser.setCookie("session_token=app-secret")
    await browser.setApiCookie("session_token=api-secret")

    expect(calls.map(readActionArgs)).toEqual([
      [
        "cookies",
        "set",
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
        "cookies",
        "set",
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
    const calls: AgentBrowserExecutionRequest[] = []
    const browser = createBrowserSession(httpEnv, "http-cookie-test", {
      execute: recordSuccessfulCommands(calls),
    })

    await browser.setCookie("session_token=app-secret")
    await browser.setApiCookie("session_token=api-secret")

    expect(calls.map(readActionArgs)).toEqual([
      [
        "cookies",
        "set",
        "session_token",
        "app-secret",
        "--url",
        httpEnv.HARNESS_APP_URL,
        "--httpOnly",
        "--sameSite",
        "Lax",
      ],
      [
        "cookies",
        "set",
        "session_token",
        "api-secret",
        "--url",
        httpEnv.HARNESS_API_URL,
        "--httpOnly",
        "--sameSite",
        "Lax",
      ],
    ])
    expect(calls.every((call) => !call.args.includes("--secure"))).toBe(true)
  })

  it("fails stale commands once and leaves cleanup explicit", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    const browser = createBrowserSession(env, "stale-fail-fast-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)
        if (request.command === "open") {
          throw new BrowserCommandError({
            category: "stale-session-profile-lock",
            command: "open",
          })
        }
        return successfulOutput()
      },
    })

    const error = await captureRejectedError(() => browser.open("/settings"))

    expect(error).toBeInstanceOf(BrowserCommandError)
    if (!(error instanceof BrowserCommandError)) {
      throw new Error("Expected a BrowserCommandError.")
    }
    expect(error.details).toMatchObject({
      category: "stale-session-profile-lock",
      command: "open",
      session: "stale-fail-fast-test",
    })
    expect(calls.map((call) => call.command)).toEqual(["open"])
    expect(cleanedProfiles).toEqual([])

    await browser.close()

    expect(calls.map((call) => call.command)).toEqual(["open", "close"])
    expect(cleanedProfiles).toEqual(["/tmp/browser-test-profile/stale-fail-fast-test"])
  })

  it("attempts a bounded close and removes profile state even when close fails", async () => {
    const secret = "close-failure-secret"
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    const browser = createBrowserSession(env, "cleanup-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)
        throw new Error(secret)
      },
    })

    const error = await captureRejectedError(() => browser.close())
    const [closeRequest] = calls

    expect(calls).toHaveLength(1)
    expect(closeRequest).toMatchObject({
      command: "close",
      timeoutMs: AGENT_BROWSER_CLEANUP_TIMEOUT_MS,
    })
    expect(closeRequest).toBeDefined()
    if (closeRequest === undefined) {
      throw new Error("Expected one cleanup request.")
    }
    expect(readActionArgs(closeRequest)).toEqual(["close", "--all"])
    expect(cleanedProfiles).toEqual(["/tmp/browser-test-profile/cleanup-test"])
    expect(String(error)).not.toContain(secret)
  })

  it("rejects session names that could escape the owned profile root", () => {
    expect(() => createBrowserSession(env, "../shared-profile")).toThrow(BrowserCommandError)
  })
})

function recordSuccessfulCommands(calls: AgentBrowserExecutionRequest[]) {
  return async (request: AgentBrowserExecutionRequest) => {
    calls.push(request)
    return successfulOutput()
  }
}

function readActionArgs(request: AgentBrowserExecutionRequest): readonly string[] {
  return request.args.slice(10)
}

function successfulOutput(result?: unknown): string {
  return JSON.stringify({ data: { result }, error: null, success: true })
}

async function captureRejectedError(operation: () => Promise<unknown>): Promise<unknown> {
  try {
    await operation()
  } catch (error) {
    return error
  }

  throw new Error("Expected operation to reject.")
}
