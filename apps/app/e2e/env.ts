export function createE2eChildProcessEnv(
  overrides: Readonly<Record<string, string>> = {}
): NodeJS.ProcessEnv {
  return { ...process.env, ...overrides }
}
