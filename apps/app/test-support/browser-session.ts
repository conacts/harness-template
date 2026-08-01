import { execFile } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { z } from "zod"

const execFileAsync = promisify(execFile)
const agentBrowserCommand = fileURLToPath(
  new URL("../node_modules/.bin/agent-browser", import.meta.url)
)
const browserCommandResultSchema = z.object({
  data: z.object({ result: z.unknown().optional() }).loose(),
  success: z.boolean(),
})

type BrowserTestEnv = {
  readonly HARNESS_API_URL: string
  readonly HARNESS_APP_URL: string
  readonly HARNESS_BROWSER_PROFILE: string
}

type AgentBrowserExecutor = (args: readonly string[]) => Promise<string>

type CreateBrowserSessionOptions = {
  readonly execute?: AgentBrowserExecutor
}

export function createBrowserSession(
  env: BrowserTestEnv,
  session: string,
  options: CreateBrowserSessionOptions = {}
) {
  const profile = path.join(env.HARNESS_BROWSER_PROFILE, session)
  const execute = options.execute ?? executeAgentBrowser

  async function run(args: string[]) {
    try {
      const stdout = await execute([
        "--json",
        "--ignore-https-errors",
        "--profile",
        profile,
        "--session",
        session,
        ...args,
      ])

      return parseAgentBrowserCommandOutput(stdout, args)
    } catch {
      throw browserCommandFailure(args)
    }
  }

  async function setCookieForUrl(cookieHeader: string, url: string) {
    const cookie = readCookie(cookieHeader)

    await run([
      "cookies",
      "set",
      cookie.name,
      cookie.value,
      "--url",
      url,
      "--httpOnly",
      "--secure",
      "--sameSite",
      "Lax",
    ])
  }

  return {
    check: (selector: string) => run(["check", selector]),
    clickButton: (name: string) =>
      run(["find", "role", "button", "click", "--name", name, "--exact"]),
    clickButtonByAriaLabel: async (name: string) => {
      const focused = await run([
        "eval",
        `(() => { const button = Array.from(document.querySelectorAll("button")).find((candidate) => candidate.getAttribute("aria-label") === ${JSON.stringify(name)}); if (!(button instanceof HTMLButtonElement) || button.disabled) return false; button.focus(); return document.activeElement === button; })()`,
      ])

      if (focused !== true) {
        throw browserCommandFailure(["click"])
      }

      await run(["press", "Enter"])
      await run(["wait", "100"])
    },
    clickButtonByText: async (name: string) => {
      const clicked = await run([
        "eval",
        `(() => { const button = Array.from(document.querySelectorAll("button")).find((candidate) => candidate.textContent?.trim() === ${JSON.stringify(name)}); button?.click(); return Boolean(button); })()`,
      ])

      if (clicked !== true) {
        throw browserCommandFailure(["click"])
      }

      await run(["wait", "100"])
    },
    clickText: async (text: string) => {
      const clicked = await run([
        "eval",
        `(() => { const element = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find((candidate) => candidate.textContent?.trim() === ${JSON.stringify(text)} && candidate.getClientRects().length > 0); if (!(element instanceof HTMLElement)) return false; element.click(); return true; })()`,
      ])

      if (clicked !== true) {
        throw browserCommandFailure(["click"])
      }

      await run(["wait", "100"])
    },
    close: () => run(["close"]),
    fill: async (label: string, value: string) => {
      const filled = await run(["eval", createFillControlByLabelScript(label, value)])

      if (filled !== true) {
        throw browserCommandFailure(["fill"])
      }
    },
    fillSelector: (selector: string, value: string) => run(["fill", selector, value]),
    hasFrameworkError: () =>
      run([
        "eval",
        'Boolean(document.querySelector("[data-nextjs-dialog], #webpack-dev-server-client-overlay"))',
      ]),
    hasText: (text: string) =>
      run(["eval", `document.body.textContent?.includes(${JSON.stringify(text)}) ?? false`]),
    isButtonDisabled: (name: string) =>
      run([
        "eval",
        `Array.from(document.querySelectorAll("button")).some((button) => button.textContent?.trim() === ${JSON.stringify(name)} && button.disabled)`,
      ]),
    isControlDisabled: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLButtonElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
      ]),
    isDisabled: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
      ]),
    open: (location: string) => run(["open", new URL(location, env.HARNESS_APP_URL).toString()]),
    openWithHeaders: (location: string, headers: Readonly<Record<string, string>>) =>
      run([
        "open",
        new URL(location, env.HARNESS_APP_URL).toString(),
        "--headers",
        JSON.stringify(headers),
      ]),
    openApi: (location: string) => run(["open", new URL(location, env.HARNESS_API_URL).toString()]),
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
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
      ]),
    readSelectValue: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLSelectElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
      ]),
    reload: () => run(["reload"]),
    readPageErrors: () => run(["errors"]).then((errors) => errors ?? []),
    select: (selector: string, value: string) => run(["select", selector, value]),
    setApiCookie: (cookieHeader: string) => setCookieForUrl(cookieHeader, env.HARNESS_API_URL),
    setCookie: (cookieHeader: string) => setCookieForUrl(cookieHeader, env.HARNESS_APP_URL),
    waitForText: (text: string) => run(["wait", "--text", text]),
  }
}

export function parseAgentBrowserCommandOutput(stdout: string, args: readonly string[]) {
  try {
    const parsed = browserCommandResultSchema.safeParse(JSON.parse(stdout))

    if (!parsed.success || !parsed.data.success) {
      throw browserCommandFailure(args)
    }

    return parsed.data.data.result
  } catch {
    throw browserCommandFailure(args)
  }
}

async function executeAgentBrowser(args: readonly string[]): Promise<string> {
  const { stdout } = await execFileAsync(agentBrowserCommand, [...args], {
    maxBuffer: 1_000_000,
  })

  return stdout
}

function browserCommandFailure(args: readonly string[]) {
  const command = args[0] ?? "command"

  return new Error(`Browser ${command} command failed. Browser command output is redacted.`)
}

function createFillControlByLabelScript(label: string, value: string) {
  return `(() => {
    const label = Array.from(document.querySelectorAll("label")).find(
      (candidate) => candidate.textContent?.trim() === ${JSON.stringify(label)}
    );
    const control = label?.htmlFor
      ? document.getElementById(label.htmlFor)
      : label?.querySelector("input, textarea");
    if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement)) {
      return false;
    }
    const prototype = control instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLTextAreaElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (!setter) {
      return false;
    }
    control.focus();
    setter.call(control, ${JSON.stringify(value)});
    control.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      data: ${JSON.stringify(value)},
      inputType: "insertText",
    }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
    return control.value === ${JSON.stringify(value)};
  })()`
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
