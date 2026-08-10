import { createHash } from "node:crypto"
import { rm } from "node:fs/promises"
import path from "node:path"

import {
  AGENT_BROWSER_CLEANUP_TIMEOUT_MS,
  AGENT_BROWSER_COMMAND_TIMEOUT_MS,
  BrowserCommandError,
  executeAgentBrowser,
  normalizeBrowserFailure,
  parseAgentBrowserCommandOutput,
  type AgentBrowserExecutor,
} from "./agent-browser-driver"

type BrowserTestEnv = {
  readonly HARNESS_API_URL: string
  readonly HARNESS_APP_URL: string
  readonly HARNESS_BROWSER_PROFILE: string
}

type CreateBrowserSessionOptions = {
  readonly cleanupProfile?: (profile: string) => Promise<void>
  readonly execute?: AgentBrowserExecutor
}

type ReplaySafety = "never" | "non-mutating"

export function createBrowserSession(
  env: BrowserTestEnv,
  session: string,
  options: CreateBrowserSessionOptions = {}
) {
  assertSafeSessionName(session)
  const profile = path.join(env.HARNESS_BROWSER_PROFILE, session)
  const driverSession = createDriverSessionName(session)
  const execute = options.execute ?? executeAgentBrowser
  const cleanupProfile = options.cleanupProfile ?? removeOwnedProfile
  const commandPrefix = [
    "--json",
    "--ignore-https-errors",
    "--profile",
    profile,
    "--session",
    driverSession,
    "--namespace",
    driverSession,
    "--idle-timeout",
    "10s",
  ] as const
  let closePromise: Promise<unknown> | undefined

  async function run(
    args: string[],
    replaySafety: ReplaySafety = "never",
    recoveryAttempted = false
  ): Promise<unknown> {
    const command = args[0] ?? "command"

    try {
      const stdout = await execute({
        args: [...commandPrefix, ...args],
        command,
        timeoutMs: AGENT_BROWSER_COMMAND_TIMEOUT_MS,
      })

      return parseAgentBrowserCommandOutput(stdout, args, {
        ...(recoveryAttempted ? { recoveryAttempted: true } : {}),
        session,
      })
    } catch (cause) {
      const failure = normalizeBrowserFailure(cause, {
        category: "launcher-service",
        command,
        ...(recoveryAttempted ? { recoveryAttempted: true } : {}),
        session,
      })

      if (
        replaySafety === "non-mutating" &&
        !recoveryAttempted &&
        failure.details.category === "stale-session-profile-lock"
      ) {
        await recoverStaleSession()
        return run(args, replaySafety, true)
      }

      throw failure
    }
  }

  async function recoverStaleSession(): Promise<void> {
    try {
      await execute({
        args: [...commandPrefix, "close", "--all"],
        command: "close",
        timeoutMs: AGENT_BROWSER_CLEANUP_TIMEOUT_MS,
      })
    } catch {
      // The stale daemon may be unreachable. Its session-owned profile is still safe to remove.
    }

    try {
      await cleanupProfile(profile)
    } catch {
      throw new BrowserCommandError({
        category: "stale-session-profile-lock",
        command: "recover",
        recoveryAttempted: true,
        session,
      })
    }
  }

  async function close(): Promise<unknown> {
    closePromise ??= (async () => {
      let closeFailure: BrowserCommandError | undefined

      try {
        const stdout = await execute({
          args: [...commandPrefix, "close", "--all"],
          command: "close",
          timeoutMs: AGENT_BROWSER_CLEANUP_TIMEOUT_MS,
        })
        parseAgentBrowserCommandOutput(stdout, ["close"], { session })
      } catch (cause) {
        closeFailure = normalizeBrowserFailure(cause, {
          category: "launcher-service",
          command: "close",
          session,
        })
      }

      try {
        await cleanupProfile(profile)
      } catch {
        throw new BrowserCommandError({
          category: "launcher-service",
          command: "cleanup",
          session,
        })
      }

      if (closeFailure !== undefined) {
        throw closeFailure
      }
    })()

    return closePromise
  }

  async function openAndWait(location: string, headers?: Readonly<Record<string, string>>) {
    const args = ["open", location]

    if (headers !== undefined) {
      args.push("--headers", JSON.stringify(headers))
    }

    await run(args, "non-mutating")
    await run(["wait", "--load", "networkidle"], "non-mutating")
  }

  async function reloadAndWait() {
    await run(["reload"], "non-mutating")
    await run(["wait", "--load", "networkidle"], "non-mutating")
  }

  async function setCookieForUrl(cookieHeader: string, url: string) {
    const cookie = readCookie(cookieHeader)
    const cookieArgs = ["cookies", "set", cookie.name, cookie.value, "--url", url, "--httpOnly"]

    if (new URL(url).protocol === "https:") {
      cookieArgs.push("--secure")
    }

    cookieArgs.push("--sameSite", "Lax")
    await run(cookieArgs)
  }

  return {
    checkCheckbox: (name: string) =>
      run(["find", "role", "checkbox", "check", "--name", name, "--exact"]),
    clickButton: (name: string) =>
      run(["find", "role", "button", "click", "--name", name, "--exact"]),
    clickRadioMenuItem: (name: string) =>
      run(["find", "role", "menuitemradio", "click", "--name", name, "--exact"]),
    close,
    fill: (label: string, value: string) => run(["find", "label", label, "fill", value, "--exact"]),
    fillSelector: (selector: string, value: string) => run(["fill", selector, value]),
    hasFrameworkError: () =>
      run(
        [
          "eval",
          'Boolean(document.querySelector("[data-nextjs-dialog], #webpack-dev-server-client-overlay"))',
        ],
        "non-mutating"
      ),
    hasText: (text: string) =>
      run(
        ["eval", `document.body.textContent?.includes(${JSON.stringify(text)}) ?? false`],
        "non-mutating"
      ),
    isButtonDisabled: (name: string) =>
      run(
        [
          "eval",
          `Array.from(document.querySelectorAll("button")).some((button) => button.textContent?.trim() === ${JSON.stringify(name)} && button.disabled)`,
        ],
        "non-mutating"
      ),
    isControlDisabled: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLButtonElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
        ],
        "non-mutating"
      ),
    isDisabled: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
        ],
        "non-mutating"
      ),
    open: (location: string) => openAndWait(new URL(location, env.HARNESS_APP_URL).toString()),
    openApi: (location: string) => openAndWait(new URL(location, env.HARNESS_API_URL).toString()),
    openWithHeaders: (location: string, headers: Readonly<Record<string, string>>) =>
      openAndWait(new URL(location, env.HARNESS_APP_URL).toString(), headers),
    patchJsonStatus: (location: string, body: unknown) =>
      run([
        "eval",
        `fetch(${JSON.stringify(location)}, { body: ${JSON.stringify(JSON.stringify(body))}, credentials: "same-origin", headers: { "content-type": "application/json" }, method: "PATCH" }).then((response) => response.status)`,
      ]),
    postJsonStatus: (location: string, body: unknown) =>
      run([
        "eval",
        `fetch(${JSON.stringify(location)}, { body: ${JSON.stringify(JSON.stringify(body))}, credentials: "same-origin", headers: { "content-type": "application/json" }, method: "POST" }).then((response) => response.status)`,
      ]),
    readInputValue: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
        ],
        "non-mutating"
      ),
    waitForHeading: (name: string) =>
      run(["find", "role", "heading", "text", "--name", name, "--exact"], "non-mutating"),
    readPageErrors: () => run(["errors"], "non-mutating").then((errors) => errors ?? []),
    readSelectValue: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLSelectElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
        ],
        "non-mutating"
      ),
    reload: reloadAndWait,
    select: (selector: string, value: string) => run(["select", selector, value]),
    setApiCookie: (cookieHeader: string) => setCookieForUrl(cookieHeader, env.HARNESS_API_URL),
    setCookie: (cookieHeader: string) => setCookieForUrl(cookieHeader, env.HARNESS_APP_URL),
    waitForNetworkIdle: () => run(["wait", "--load", "networkidle"], "non-mutating"),
    waitForText: (text: string) => run(["wait", "--text", text], "non-mutating"),
  }
}

function assertSafeSessionName(session: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(session)) {
    throw new BrowserCommandError({ category: "launcher-service", command: "session" })
  }
}

function removeOwnedProfile(profile: string): Promise<void> {
  return rm(profile, { force: true, maxRetries: 2, recursive: true, retryDelay: 50 })
}

function createDriverSessionName(session: string): string {
  return `e2e-${createHash("sha256").update(session).digest("hex").slice(0, 16)}`
}

function readCookie(cookieHeader: string) {
  const pair = cookieHeader.split(";", 1)[0]
  const separator = pair?.indexOf("=") ?? -1

  if (pair === undefined || pair.length === 0 || separator <= 0) {
    throw new Error("Browser test login returned an invalid cookie header.")
  }

  return {
    name: pair.slice(0, separator),
    value: pair.slice(separator + 1),
  }
}
