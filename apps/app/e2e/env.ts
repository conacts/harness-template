export function createE2eChildProcessEnv(
  overrides: Readonly<Record<string, string>> = {}
): NodeJS.ProcessEnv {
  return { ...process.env, ...overrides }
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
