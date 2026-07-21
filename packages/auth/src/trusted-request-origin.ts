import { trustedAppOrigins } from "./env.js"
import { isRequestOriginTrusted } from "./request-origin.js"

export function isTrustedAppRequestOrigin(request: Request): boolean {
  return isRequestOriginTrusted(request, trustedAppOrigins)
}
