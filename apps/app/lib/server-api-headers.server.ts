import { createTrustedIngressHeaders } from "@repo/auth/trusted-ingress"

type HeaderReader = {
  get(name: string): string | null
}

export function createServerApiRequestHeaders(
  incomingHeaders: HeaderReader,
  options: {
    readonly clientIp?: string
    readonly headers?: HeadersInit
    readonly includeCookie?: boolean
    readonly includeUserAgent?: boolean
    readonly now?: number
    readonly secret: string
  }
): Headers {
  const headers = new Headers(options.headers)
  const cookie = incomingHeaders.get("cookie")
  const userAgent = incomingHeaders.get("user-agent")?.trim()
  const trustedIngressHeaders = createTrustedIngressHeaders({
    clientIp: options.clientIp,
    now: options.now,
    secret: options.secret,
  })

  if (options.includeCookie !== false && cookie && cookie.length <= 16 * 1024) {
    headers.set("cookie", cookie)
  }

  if (options.includeUserAgent && userAgent) {
    headers.set("user-agent", userAgent)
  }

  for (const [name, value] of trustedIngressHeaders) {
    headers.set(name, value)
  }

  return headers
}
