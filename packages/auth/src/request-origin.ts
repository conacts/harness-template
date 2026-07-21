function normalizeOrigin(
  value: string,
  options: { readonly requireExact: boolean }
): string | undefined {
  try {
    const url = new URL(value)

    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      (options.requireExact && url.origin !== value) ||
      url.username ||
      url.password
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
  const normalizedRequestOrigin = requestOrigin
    ? normalizeOrigin(requestOrigin, { requireExact: true })
    : undefined

  if (!normalizedRequestOrigin) {
    return false
  }

  return trustedOrigins.some(
    (trustedOrigin) =>
      normalizeOrigin(trustedOrigin, { requireExact: false }) === normalizedRequestOrigin
  )
}
