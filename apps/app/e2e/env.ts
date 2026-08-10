export type E2eRunnerEnvironment = Readonly<
  Pick<
    NodeJS.ProcessEnv,
    | "HARNESS_API_PORT"
    | "HARNESS_API_SERVICE_NAME"
    | "HARNESS_API_URL"
    | "HARNESS_APP_PORT"
    | "HARNESS_APP_SERVICE_NAME"
    | "HARNESS_APP_URL"
    | "HARNESS_WEB_PORT"
    | "HARNESS_WEB_SERVICE_NAME"
    | "HARNESS_WEB_URL"
  >
>

export function createE2eChildProcessEnv(
  overrides: Readonly<Record<string, string>> = {}
): NodeJS.ProcessEnv {
  return { ...process.env, ...overrides }
}

export function readE2eRunnerEnvironment(
  runtimeEnv: NodeJS.ProcessEnv = process.env
): E2eRunnerEnvironment {
  return {
    HARNESS_API_PORT: runtimeEnv.HARNESS_API_PORT,
    HARNESS_API_SERVICE_NAME: runtimeEnv.HARNESS_API_SERVICE_NAME,
    HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
    HARNESS_APP_PORT: runtimeEnv.HARNESS_APP_PORT,
    HARNESS_APP_SERVICE_NAME: runtimeEnv.HARNESS_APP_SERVICE_NAME,
    HARNESS_APP_URL: runtimeEnv.HARNESS_APP_URL,
    HARNESS_WEB_PORT: runtimeEnv.HARNESS_WEB_PORT,
    HARNESS_WEB_SERVICE_NAME: runtimeEnv.HARNESS_WEB_SERVICE_NAME,
    HARNESS_WEB_URL: runtimeEnv.HARNESS_WEB_URL,
  }
}

export function readBrowserInteractionRepeatCount(
  value = process.env.HARNESS_E2E_BROWSER_INTERACTION_REPEATS
): number {
  if (value === undefined) {
    return 1
  }

  const repeatCount = Number(value)

  if (!Number.isInteger(repeatCount) || repeatCount < 1 || repeatCount > 20) {
    throw new Error("Browser interaction repeat count must be an integer from 1 through 20.")
  }

  return repeatCount
}
