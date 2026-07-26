import { NextResponse, type NextRequest } from "next/server"

import {
  browserSecurityHeaders,
  createContentSecurityPolicy,
  createRequestId,
  isRequestId,
} from "@repo/next-config"

import { deploymentRuntime, env } from "./env"

export function proxy(request: NextRequest): NextResponse {
  const requestHeaders = new Headers(request.headers)
  const nonce = createRequestId()
  const requestId = requestHeaders.get("x-request-id")
  const correlationId = isRequestId(requestId) ? requestId : createRequestId()
  const contentSecurityPolicy = createContentSecurityPolicy({
    hasGoogleAnalytics: Boolean(env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
    isDevelopment: env.NODE_ENV === "development",
    nonce,
  })

  requestHeaders.set("content-security-policy", contentSecurityPolicy)
  requestHeaders.set("x-nonce", nonce)
  requestHeaders.set("x-request-id", correlationId)

  const response = NextResponse.next({ request: { headers: requestHeaders } })

  for (const [name, value] of Object.entries(browserSecurityHeaders)) {
    response.headers.set(name, value)
  }

  response.headers.set("content-security-policy", contentSecurityPolicy)
  response.headers.set("x-request-id", correlationId)

  if (isHttpsRequest(request)) {
    response.headers.set("strict-transport-security", "max-age=63072000; includeSubDomains")
  }

  return response
}

function isHttpsRequest(request: NextRequest): boolean {
  if (deploymentRuntime.kind === "self-hosted") {
    return new URL(env.NEXT_PUBLIC_APP_URL).protocol === "https:"
  }

  return (
    request.nextUrl.protocol === "https:" ||
    (deploymentRuntime.kind === "vercel" && request.headers.get("x-forwarded-proto") === "https")
  )
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
