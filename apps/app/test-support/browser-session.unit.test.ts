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
  it("isolates every command by session namespace and owned profile", async () => {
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

  it("keeps isolated daemons alive across intentional multi-session gaps", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const browser = createBrowserSession(env, "long-lived-session-test", {
      execute: recordSuccessfulCommands(calls),
    })

    await browser.clickButton("Continue")

    const request = calls[0]
    expect(request).toBeDefined()
    if (request === undefined) {
      throw new Error("Expected one browser command.")
    }
    const idleTimeoutIndex = request.args.indexOf("--idle-timeout")
    expect(idleTimeoutIndex).toBeGreaterThanOrEqual(0)
    expect(request.args[idleTimeoutIndex + 1]).toBe("1h")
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

  it("recovers stale state once before replaying a self-contained navigation", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    let firstOpen = true
    const browser = createBrowserSession(env, "stale-read-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)

        if (request.command === "open" && firstOpen) {
          firstOpen = false
          throw new BrowserCommandError({
            category: "stale-session-profile-lock",
            command: "open",
          })
        }

        return successfulOutput()
      },
    })

    await browser.open("/")

    expect(calls.map((call) => call.command)).toEqual(["open", "close", "open", "wait"])
    expect(cleanedProfiles).toEqual(["/tmp/browser-test-profile/stale-read-test"])
  })

  it("restores navigation before replaying a state-dependent read", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    let firstRead = true
    const browser = createBrowserSession(env, "stale-navigation-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)

        if (request.command === "eval" && firstRead) {
          firstRead = false
          throw new BrowserCommandError({
            category: "stale-session-profile-lock",
            command: "eval",
          })
        }

        return successfulOutput(true)
      },
    })

    await browser.openWithHeaders("/settings", { "Next-Test-Data": "fixture" })
    await browser.hasText("API keys")

    expect(calls.map((call) => call.command)).toEqual([
      "open",
      "wait",
      "eval",
      "close",
      "open",
      "wait",
      "eval",
    ])
    const restoredOpen = calls[4]
    expect(restoredOpen).toBeDefined()
    if (restoredOpen === undefined) {
      throw new Error("Expected recovery to restore the prior navigation.")
    }
    expect(readActionArgs(restoredOpen)).toEqual([
      "open",
      `${env.HARNESS_APP_URL}/settings`,
      "--headers",
      '{"Next-Test-Data":"fixture"}',
    ])
    expect(cleanedProfiles).toEqual(["/tmp/browser-test-profile/stale-navigation-test"])
  })

  it("records navigation before recovering a stale initial network wait", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    let firstWait = true
    const browser = createBrowserSession(env, "stale-initial-wait-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)

        if (request.command === "wait" && firstWait) {
          firstWait = false
          throw new BrowserCommandError({
            category: "stale-session-profile-lock",
            command: "wait",
          })
        }

        return successfulOutput()
      },
    })

    await browser.openWithHeaders("/settings", { "Next-Test-Data": "fixture" })

    expect(calls.map((call) => call.command)).toEqual([
      "open",
      "wait",
      "close",
      "open",
      "wait",
      "wait",
    ])
    const restoredOpen = calls[3]
    expect(restoredOpen).toBeDefined()
    if (restoredOpen === undefined) {
      throw new Error("Expected recovery to restore the initial navigation.")
    }
    expect(readActionArgs(restoredOpen)).toEqual([
      "open",
      `${env.HARNESS_APP_URL}/settings`,
      "--headers",
      '{"Next-Test-Data":"fixture"}',
    ])
    expect(cleanedProfiles).toEqual(["/tmp/browser-test-profile/stale-initial-wait-test"])
  })

  it("fails stale reads without cleanup when prior mutations make restoration unsafe", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    let firstRead = true
    const browser = createBrowserSession(env, "stateful-stale-read-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)

        if (request.command === "eval" && firstRead) {
          firstRead = false
          throw new BrowserCommandError({
            category: "stale-session-profile-lock",
            command: "eval",
          })
        }

        return successfulOutput(true)
      },
    })

    await browser.setCookie("session_token=app-secret")
    await browser.open("/settings")
    const error = await captureRejectedError(() => browser.hasText("API keys"))

    expect(error).toBeInstanceOf(BrowserCommandError)
    expect(calls.map((call) => call.command)).toEqual(["cookies", "open", "wait", "eval"])
    expect(cleanedProfiles).toEqual([])
  })

  it("never recovers or replays a mutating action", async () => {
    const calls: AgentBrowserExecutionRequest[] = []
    const cleanedProfiles: string[] = []
    const browser = createBrowserSession(env, "stale-mutation-test", {
      cleanupProfile: async (profile) => {
        cleanedProfiles.push(profile)
      },
      execute: async (request) => {
        calls.push(request)
        throw new BrowserCommandError({
          category: "stale-session-profile-lock",
          command: request.command,
        })
      },
    })

    const error = await captureRejectedError(() => browser.clickButton("Submit"))

    expect(error).toBeInstanceOf(BrowserCommandError)
    if (!(error instanceof BrowserCommandError)) {
      throw new Error("Expected a BrowserCommandError.")
    }
    expect(error.details.category).toBe("stale-session-profile-lock")
    expect(calls.map((call) => call.command)).toEqual(["find"])
    expect(cleanedProfiles).toEqual([])
  })

  it("uses a bounded close and removes profile state even when close fails", async () => {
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
