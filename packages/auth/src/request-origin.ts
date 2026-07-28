function normalizeOrigin(
  value: string,
  options: { readonly requireExact: boolean }
): string | undefined {
  try {
    const url = new URL(value)

    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      (options.requireExact && url.origin !== value) ||
      url.username.length > 0 ||
      url.password.length > 0
    ) {
      return undefined
    }

    return url.origin
  } catch {
    return undefined
  }
}

export function isRequestOriginTrusted(
  request: Request,
  trustedOrigins: readonly string[]
): boolean {
  const requestOrigin = request.headers.get("origin")
  const normalizedRequestOrigin =
    requestOrigin !== null && requestOrigin.length > 0
      ? normalizeOrigin(requestOrigin, { requireExact: true })
      : undefined

  if (normalizedRequestOrigin === undefined || normalizedRequestOrigin.length === 0) {
    return false
  }

  return trustedOrigins.some(
    (trustedOrigin) =>
      normalizeOrigin(trustedOrigin, { requireExact: false }) === normalizedRequestOrigin
  )
}
