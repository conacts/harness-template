export function getErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined
  }

  const code = (error as { code?: unknown }).code

  return typeof code === "string" ? code : undefined
}

export function isPostgresUrl(value: string): boolean {
  try {
    const url = new URL(value)

    return url.protocol === "postgres:" || url.protocol === "postgresql:"
  } catch {
    return false
  }
}

export function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return getErrorCode(error) === "EPERM"
  }
}
