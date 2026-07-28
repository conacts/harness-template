import { createHmac, timingSafeEqual } from "node:crypto"
import { isIP } from "node:net"

export const trustedIngressClientIpHeader = "x-harness-ingress-client-ip"
export const trustedIngressIssuedAtHeader = "x-harness-ingress-issued-at"
export const trustedIngressSignatureHeader = "x-harness-ingress-signature"
export const trustedClientIpHeader = "x-harness-trusted-client-ip"
export const unknownTrustedClientIp = "0.0.0.0"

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
  const clientIp = normalizeTrustedClientIp(input.clientIp)
  const issuedAt = input.now ?? Date.now()

  if (clientIp === undefined || clientIp.length === 0 || !Number.isSafeInteger(issuedAt)) {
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
  const clientIpValue = headers.get(trustedIngressClientIpHeader)?.trim()
  const clientIp = normalizeTrustedClientIp(clientIpValue)
  const issuedAtValue = headers.get(trustedIngressIssuedAtHeader)?.trim()
  const signature = headers.get(trustedIngressSignatureHeader)?.trim()

  if (
    clientIpValue === undefined ||
    clientIpValue.length === 0 ||
    clientIp === undefined ||
    clientIp.length === 0 ||
    issuedAtValue === undefined ||
    issuedAtValue.length === 0 ||
    !/^\d+$/.test(issuedAtValue) ||
    signature === undefined ||
    signature.length === 0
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

  const expected = signTrustedIngressIdentity(clientIpValue, issuedAtValue, options.secret)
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

export function normalizeTrustedClientIp(value: string | null | undefined): string | undefined {
  const candidate = value?.trim()
  const zoneSeparator = candidate?.indexOf("%") ?? -1
  const address = zoneSeparator > 0 ? candidate?.slice(0, zoneSeparator) : candidate
  const ipVersion = address !== undefined && address.length > 0 ? isIP(address) : 0

  if (address === undefined || address.length === 0 || ipVersion === 0) {
    return undefined
  }

  if (ipVersion === 4) {
    return address
  }

  const hostname = new URL(`http://[${address}]/`).hostname.slice(1, -1)
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(hostname)

  if (!mapped) {
    return hostname
  }

  const high = Number.parseInt(mapped[1] ?? "", 16)
  const low = Number.parseInt(mapped[2] ?? "", 16)

  return `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`
}

function signTrustedIngressIdentity(clientIp: string, issuedAt: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${signatureVersion}\n${issuedAt}\n${clientIp}`)
    .digest("base64url")
}
