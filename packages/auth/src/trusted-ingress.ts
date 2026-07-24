import { createHmac, timingSafeEqual } from "node:crypto"
import { isIP } from "node:net"

export const trustedIngressClientIpHeader = "x-harness-ingress-client-ip"
export const trustedIngressIssuedAtHeader = "x-harness-ingress-issued-at"
export const trustedIngressSignatureHeader = "x-harness-ingress-signature"

const signatureVersion = "v1"
const defaultMaxAgeMs = 60_000
const defaultFutureSkewMs = 10_000

type HeaderReader = {
  get(name: string): string | null
}

export function createTrustedIngressHeaders(input: {
  readonly clientIp: string | null | undefined
  readonly now?: number
  readonly secret: string
}): Headers {
  const headers = new Headers()
  const clientIp = input.clientIp?.trim()
  const issuedAt = input.now ?? Date.now()

  if (!clientIp || isIP(clientIp) === 0 || !Number.isSafeInteger(issuedAt)) {
    return headers
  }

  const issuedAtValue = String(issuedAt)
  headers.set(trustedIngressClientIpHeader, clientIp)
  headers.set(trustedIngressIssuedAtHeader, issuedAtValue)
  headers.set(
    trustedIngressSignatureHeader,
    signTrustedIngressIdentity(clientIp, issuedAtValue, input.secret)
  )

  return headers
}

export function getVerifiedTrustedIngressClientIp(
  headers: HeaderReader,
  options: {
    readonly futureSkewMs?: number
    readonly maxAgeMs?: number
    readonly now?: number
    readonly secret: string
  }
): string | undefined {
  const clientIp = headers.get(trustedIngressClientIpHeader)?.trim()
  const issuedAtValue = headers.get(trustedIngressIssuedAtHeader)?.trim()
  const signature = headers.get(trustedIngressSignatureHeader)?.trim()

  if (
    !clientIp ||
    isIP(clientIp) === 0 ||
    !issuedAtValue ||
    !/^\d+$/.test(issuedAtValue) ||
    !signature
  ) {
    return undefined
  }

  const issuedAt = Number(issuedAtValue)
  const now = options.now ?? Date.now()
  const maxAgeMs = options.maxAgeMs ?? defaultMaxAgeMs
  const futureSkewMs = options.futureSkewMs ?? defaultFutureSkewMs

  if (
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(now) ||
    issuedAt < now - maxAgeMs ||
    issuedAt > now + futureSkewMs
  ) {
    return undefined
  }

  const expected = signTrustedIngressIdentity(clientIp, issuedAtValue, options.secret)
  const expectedBytes = Buffer.from(expected)
  const providedBytes = Buffer.from(signature)

  if (
    expectedBytes.byteLength !== providedBytes.byteLength ||
    !timingSafeEqual(expectedBytes, providedBytes)
  ) {
    return undefined
  }

  return clientIp
}

function signTrustedIngressIdentity(clientIp: string, issuedAt: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${signatureVersion}\n${issuedAt}\n${clientIp}`)
    .digest("base64url")
}
