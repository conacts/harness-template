export function mergeServerApiRequestHeaders(
  cookie: string,
  trustedHeaders?: HeadersInit
): HeadersInit | undefined {
  if (!trustedHeaders) {
    return cookie ? { cookie } : undefined
  }

  const headers = new Headers(trustedHeaders)

  if (cookie) {
    headers.set("cookie", cookie)
  }

  return headers
}
