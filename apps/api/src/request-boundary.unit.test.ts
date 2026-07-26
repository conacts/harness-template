import {
  createTrustedIngressHeaders,
  trustedClientIpHeader,
  trustedIngressClientIpHeader,
  trustedIngressIssuedAtHeader,
  trustedIngressSignatureHeader,
  unknownTrustedClientIp,
} from "@repo/auth/trusted-ingress"
import { describe, expect, it } from "vitest"

import { createApiRequestBoundary } from "./request-boundary.js"

const identitySecret = "test-trusted-ingress-secret-at-least-32-characters"
const now = 1_750_000_000_000

describe("API request boundary", () => {
  it.each([
    ["10.0.0.42", "10.0.0.42"],
    ["::ffff:10.0.0.42", "10.0.0.42"],
    ["2001:0db8:0000:0000:0000:0000:0000:0001", "2001:db8::1"],
  ])("uses the normalized direct transport peer %s", (peer, expected) => {
    const request = requestWithPeer(
      new Request("http://staging.local:4101/ready", {
        headers: {
          forwarded: "for=198.51.100.20;proto=https",
          "x-forwarded-for": "198.51.100.20",
          "x-forwarded-proto": "https",
          "x-harness-trusted-client-ip": "198.51.100.21",
          "x-real-ip": "198.51.100.22",
          "x-vercel-forwarded-for": "198.51.100.23",
        },
      }),
      peer
    )

    const trustedRequest = createApiRequestBoundary({
      identitySecret,
      request,
      runtime: "self-hosted",
    })

    expect(trustedRequest.headers.get(trustedClientIpHeader)).toBe(expected)
    expect(trustedRequest.headers.has("forwarded")).toBe(false)
    expect(trustedRequest.headers.has("x-forwarded-for")).toBe(false)
    expect(trustedRequest.headers.has("x-forwarded-proto")).toBe(false)
    expect(trustedRequest.headers.has("x-real-ip")).toBe(false)
    expect(trustedRequest.headers.has("x-vercel-forwarded-for")).toBe(false)
  })

  it("uses one bounded identity when the direct transport peer is unavailable", () => {
    const trustedRequest = createApiRequestBoundary({
      identitySecret,
      request: new Request("http://staging.local:4101/ready", {
        headers: {
          "x-forwarded-for": "198.51.100.20",
          "x-harness-trusted-client-ip": "198.51.100.21",
        },
      }),
      runtime: "self-hosted",
    })

    expect(trustedRequest.headers.get(trustedClientIpHeader)).toBe(unknownTrustedClientIp)
  })

  it.each([
    ["198.51.100.10", "198.51.100.10"],
    ["2001:0db8:0000:0000:0000:0000:0000:0001", "2001:db8::1"],
    ["198.51.100.10, 203.0.113.20", unknownTrustedClientIp],
    ["not-an-ip", unknownTrustedClientIp],
  ])("preserves Vercel's single-IP boundary for %s", (value, expected) => {
    const trustedRequest = createApiRequestBoundary({
      identitySecret,
      request: new Request("https://api.example.test/ready", {
        headers: { "x-vercel-forwarded-for": value },
      }),
      runtime: "vercel",
    })

    expect(trustedRequest.headers.get(trustedClientIpHeader)).toBe(expected)
    expect(trustedRequest.headers.has("x-vercel-forwarded-for")).toBe(false)
  })

  it("accepts a valid server signature before stripping every internal identity header", () => {
    const headers = createTrustedIngressHeaders({
      clientIp: "198.51.100.40",
      now,
      secret: identitySecret,
    })
    headers.set(trustedClientIpHeader, "198.51.100.41")
    headers.set("x-forwarded-for", "198.51.100.42")
    headers.set("x-vercel-forwarded-for", "198.51.100.43")
    const trustedRequest = createApiRequestBoundary({
      identitySecret,
      now,
      request: requestWithPeer(
        new Request("http://staging.local:4101/api/auth/session", { headers }),
        "10.0.0.42"
      ),
      runtime: "self-hosted",
    })

    expect(trustedRequest.headers.get(trustedClientIpHeader)).toBe("198.51.100.40")
    expect(trustedRequest.headers.has(trustedIngressClientIpHeader)).toBe(false)
    expect(trustedRequest.headers.has(trustedIngressIssuedAtHeader)).toBe(false)
    expect(trustedRequest.headers.has(trustedIngressSignatureHeader)).toBe(false)
    expect(trustedRequest.headers.has("x-forwarded-for")).toBe(false)
    expect(trustedRequest.headers.has("x-vercel-forwarded-for")).toBe(false)
  })

  it("ignores an invalid signature and retains the direct transport peer", () => {
    const headers = createTrustedIngressHeaders({
      clientIp: "198.51.100.40",
      now,
      secret: identitySecret,
    })
    headers.set(trustedIngressSignatureHeader, "attacker-selected")
    const trustedRequest = createApiRequestBoundary({
      identitySecret,
      now,
      request: requestWithPeer(
        new Request("http://staging.local:4101/api/auth/session", { headers }),
        "10.0.0.42"
      ),
      runtime: "self-hosted",
    })

    expect(trustedRequest.headers.get(trustedClientIpHeader)).toBe("10.0.0.42")
  })
})

function requestWithPeer(request: Request, peer: string): Request {
  Object.defineProperty(request, "ip", {
    configurable: true,
    value: peer,
  })

  return request
}
