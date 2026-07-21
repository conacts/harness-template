import { env } from "../env"

/**
 * Returns the browser origin only when it is a trusted target for an app form
 * submission. A local reverse proxy can make `request.url` internal while the
 * browser correctly reports the configured canonical app origin.
 */
export function getTrustedRequestOrigin(request: Request): string | undefined {
  const origin = request.headers.get("origin")

  if (!origin) {
    return undefined
  }

  const requestOrigin = new URL(request.url).origin

  if (origin === requestOrigin) {
    return origin
  }

  const canonicalAppOrigin = new URL(env.NEXT_PUBLIC_APP_URL).origin

  return env.HARNESS_APP_URL && origin === canonicalAppOrigin ? origin : undefined
}
