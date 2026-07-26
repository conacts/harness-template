import { describe, expect, it } from "vitest"

import {
  createTrustedIngressHeaders,
  getVerifiedTrustedIngressClientIp,
  normalizeTrustedClientIp,
  trustedIngressClientIpHeader,
  trustedIngressIssuedAtHeader,
  trustedIngressSignatureHeader,
} from "./trusted-ingress.js"

const secret = "test-trusted-ingress-secret-at-least-32-characters"
const now = 1_750_000_000_000

describe("trusted ingress identity", () => {
  it("round-trips a signed IPv4 or IPv6 client identity", () => {
    for (const clientIp of ["198.51.100.10", "2001:db8::1"]) {
      const headers = createTrustedIngressHeaders({ clientIp, now, secret })

      expect(getVerifiedTrustedIngressClientIp(headers, { now, secret })).toBe(clientIp)
    }
  })

  it.each([
    ["198.51.100.10", "198.51.100.10"],
    ["::ffff:192.0.2.1", "192.0.2.1"],
    ["::ffff:c000:201", "192.0.2.1"],
    ["2001:0db8:0000:0000:0000:0000:0000:0001", "2001:db8::1"],
    ["fe80::1%lo0", "fe80::1"],
    ["198.51.100.10, 203.0.113.20", undefined],
    ["not-an-ip", undefined],
  ])("normalizes the trusted client address %s", (value, expected) => {
    expect(normalizeTrustedClientIp(value)).toBe(expected)
  })

  it("rejects malformed, tampered, expired, and future identities", () => {
    expect(
      createTrustedIngressHeaders({
        clientIp: "198.51.100.10, 203.0.113.20",
        now,
        secret,
      }).has(trustedIngressSignatureHeader)
    ).toBe(false)

    const tampered = createTrustedIngressHeaders({ clientIp: "198.51.100.10", now, secret })
    tampered.set(trustedIngressClientIpHeader, "198.51.100.11")
    expect(getVerifiedTrustedIngressClientIp(tampered, { now, secret })).toBeUndefined()

    const expired = createTrustedIngressHeaders({ clientIp: "198.51.100.10", now, secret })
    expect(
      getVerifiedTrustedIngressClientIp(expired, { now: now + 60_001, secret })
    ).toBeUndefined()

    const future = createTrustedIngressHeaders({ clientIp: "198.51.100.10", now, secret })
    expect(getVerifiedTrustedIngressClientIp(future, { now: now - 10_001, secret })).toBeUndefined()

    const incomplete = new Headers({
      [trustedIngressClientIpHeader]: "198.51.100.10",
      [trustedIngressIssuedAtHeader]: String(now),
    })
    expect(getVerifiedTrustedIngressClientIp(incomplete, { now, secret })).toBeUndefined()
  })
})
