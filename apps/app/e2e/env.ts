export function createE2eChildProcessEnv(
  overrides: Readonly<Record<string, string>> = {}
): NodeJS.ProcessEnv {
  const childEnv = { ...process.env, ...overrides }
  delete childEnv.HARNESS_WORKSPACE
  return childEnv
}
