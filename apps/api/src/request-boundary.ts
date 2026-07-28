import type { DeploymentRuntimeKind } from "@repo/deployment/runtime"
import {
  getVerifiedTrustedIngressClientIp,
  normalizeTrustedClientIp,
  trustedClientIpHeader,
  trustedIngressClientIpHeader,
  trustedIngressIssuedAtHeader,
  trustedIngressSignatureHeader,
  unknownTrustedClientIp,
} from "@repo/auth/trusted-ingress"

const forwardedHeader = "forwarded"
const vercelClientIpHeader = "x-vercel-forwarded-for"
const realClientIpHeader = "x-real-ip"

export function createApiRequestBoundary(input: {
  readonly identitySecret: string
  readonly now?: number
  readonly request: Request
  readonly runtime: DeploymentRuntimeKind
}): Request {
  const trustedClientIp = resolveTrustedClientIp(input)
  const headers = new Headers(input.request.headers)
  const untrustedForwardingHeaders: string[] = []

  for (const name of headers.keys()) {
    if (name === forwardedHeader || name.startsWith("x-forwarded-")) {
      untrustedForwardingHeaders.push(name)
    }
  }
  for (const name of untrustedForwardingHeaders) {
    headers.delete(name)
  }

  headers.delete(realClientIpHeader)
  headers.delete(vercelClientIpHeader)
  headers.delete(trustedClientIpHeader)
  headers.delete(trustedIngressClientIpHeader)
  headers.delete(trustedIngressIssuedAtHeader)
  headers.delete(trustedIngressSignatureHeader)
  headers.set(trustedClientIpHeader, trustedClientIp)

  const body =
    input.request.method === "GET" || input.request.method === "HEAD"
      ? undefined
      : input.request.body

  return new Request(input.request.url, {
    body,
    headers,
    method: input.request.method,
    signal: input.request.signal,
    ...(body ? { duplex: "half" as const } : {}),
  })
}

function resolveTrustedClientIp(input: {
  readonly identitySecret: string
  readonly now?: number
  readonly request: Request
  readonly runtime: DeploymentRuntimeKind
}): string {
  const signedClientIp = getVerifiedTrustedIngressClientIp(input.request.headers, {
    now: input.now,
    secret: input.identitySecret,
  })

  if (signedClientIp !== undefined && signedClientIp.length > 0) {
    return signedClientIp
  }

  const runtimeClientIp =
    input.runtime === "vercel"
      ? input.request.headers.get(vercelClientIpHeader)
      : getTransportPeer(input.request)

  return normalizeTrustedClientIp(runtimeClientIp) ?? unknownTrustedClientIp
}

function getTransportPeer(request: Request): string | undefined {
  if ("ip" in request && typeof request.ip === "string") {
    return request.ip
  }

  const context: unknown = "context" in request ? request.context : undefined

  if (
    context !== null &&
    typeof context === "object" &&
    "clientAddress" in context &&
    typeof context.clientAddress === "string"
  ) {
    return context.clientAddress
  }

  return undefined
}
