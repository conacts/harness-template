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

type ReplaySafety = "never" | "restore-navigation" | "retry-command"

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
  let navigationToRestore: string[] | undefined
  let stateReplaySafe = true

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
        replaySafety !== "never" &&
        !recoveryAttempted &&
        stateReplaySafe &&
        failure.details.category === "stale-session-profile-lock"
      ) {
        const navigation = replaySafety === "restore-navigation" ? navigationToRestore : undefined

        if (replaySafety === "restore-navigation" && navigation === undefined) {
          throw failure
        }

        await recoverStaleSession()

        if (navigation !== undefined) {
          await run(navigation, "never", true)
          await run(["wait", "--load", "networkidle"], "never", true)
        }

        return run(args, "never", true)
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

    await run(args, "retry-command")
    navigationToRestore = [...args]
    await run(["wait", "--load", "networkidle"], "restore-navigation")
  }

  async function reloadAndWait() {
    await run(["reload"], "restore-navigation")
    await run(["wait", "--load", "networkidle"], "restore-navigation")
  }

  async function runMutation(args: string[]): Promise<unknown> {
    // A mutation may have partially completed even when its command reports failure. Once any
    // mutation starts, destructive profile recovery cannot safely reconstruct the page state.
    stateReplaySafe = false
    return run(args)
  }

  async function setCookieForUrl(cookieHeader: string, url: string) {
    const cookie = readCookie(cookieHeader)
    const cookieArgs = ["cookies", "set", cookie.name, cookie.value, "--url", url, "--httpOnly"]

    if (new URL(url).protocol === "https:") {
      cookieArgs.push("--secure")
    }

    cookieArgs.push("--sameSite", "Lax")
    await runMutation(cookieArgs)
  }

  return {
    checkCheckbox: (name: string) =>
      runMutation(["find", "role", "checkbox", "check", "--name", name, "--exact"]),
    clickButton: (name: string) =>
      runMutation(["find", "role", "button", "click", "--name", name, "--exact"]),
    clickRadioMenuItem: (name: string) =>
      runMutation(["find", "role", "menuitemradio", "click", "--name", name, "--exact"]),
    close,
    fill: (label: string, value: string) =>
      runMutation(["find", "label", label, "fill", value, "--exact"]),
    fillSelector: (selector: string, value: string) => runMutation(["fill", selector, value]),
    hasFrameworkError: () =>
      run(
        [
          "eval",
          'Boolean(document.querySelector("[data-nextjs-dialog], #webpack-dev-server-client-overlay"))',
        ],
        "restore-navigation"
      ),
    hasText: (text: string) =>
      run(
        ["eval", `document.body.textContent?.includes(${JSON.stringify(text)}) ?? false`],
        "restore-navigation"
      ),
    isButtonDisabled: (name: string) =>
      run(
        [
          "eval",
          `Array.from(document.querySelectorAll("button")).some((button) => button.textContent?.trim() === ${JSON.stringify(name)} && button.disabled)`,
        ],
        "restore-navigation"
      ),
    isControlDisabled: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLButtonElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
        ],
        "restore-navigation"
      ),
    isDisabled: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
        ],
        "restore-navigation"
      ),
    open: (location: string) => openAndWait(new URL(location, env.HARNESS_APP_URL).toString()),
    openApi: (location: string) => openAndWait(new URL(location, env.HARNESS_API_URL).toString()),
    openWithHeaders: (location: string, headers: Readonly<Record<string, string>>) =>
      openAndWait(new URL(location, env.HARNESS_APP_URL).toString(), headers),
    patchJsonStatus: (location: string, body: unknown) =>
      runMutation([
        "eval",
        `fetch(${JSON.stringify(location)}, { body: ${JSON.stringify(JSON.stringify(body))}, credentials: "same-origin", headers: { "content-type": "application/json" }, method: "PATCH" }).then((response) => response.status)`,
      ]),
    postJsonStatus: (location: string, body: unknown) =>
      runMutation([
        "eval",
        `fetch(${JSON.stringify(location)}, { body: ${JSON.stringify(JSON.stringify(body))}, credentials: "same-origin", headers: { "content-type": "application/json" }, method: "POST" }).then((response) => response.status)`,
      ]),
    readInputValue: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
        ],
        "restore-navigation"
      ),
    waitForHeading: (name: string) =>
      run(["find", "role", "heading", "text", "--name", name, "--exact"], "restore-navigation"),
    readPageErrors: () => run(["errors"], "restore-navigation").then((errors) => errors ?? []),
    readSelectValue: (selector: string) =>
      run(
        [
          "eval",
          `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLSelectElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
        ],
        "restore-navigation"
      ),
    reload: reloadAndWait,
    select: (selector: string, value: string) => runMutation(["select", selector, value]),
    setApiCookie: (cookieHeader: string) => setCookieForUrl(cookieHeader, env.HARNESS_API_URL),
    setCookie: (cookieHeader: string) => setCookieForUrl(cookieHeader, env.HARNESS_APP_URL),
    waitForNetworkIdle: () => run(["wait", "--load", "networkidle"], "restore-navigation"),
    waitForText: (text: string) => run(["wait", "--text", text], "restore-navigation"),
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
