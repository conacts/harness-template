import {
  getVerifiedTrustedIngressClientIp,
  trustedIngressClientIpHeader,
} from "@repo/auth/trusted-ingress"
import { describe, expect, it } from "vitest"

import { createServerApiRequestHeaders } from "./server-api-headers.server"

const secret = "test-trusted-ingress-secret-at-least-32-characters"
const now = 1_750_000_000_000

describe("server API request headers", () => {
  it("forwards only selected browser metadata with a signed client identity", () => {
    const incoming = new Headers({
      authorization: "Bearer must-not-be-forwarded",
      cookie: "better-auth.session_token=redacted",
      "user-agent": "Harness Browser/1.0",
      "x-api-key": "must-not-be-forwarded",
      "x-harness-ingress-client-ip": "attacker-selected",
      "x-vercel-forwarded-for": "198.51.100.10",
    })

    const headers = createServerApiRequestHeaders(incoming, {
      clientIp: "198.51.100.10",
      headers: { origin: "https://app.example.test" },
      includeUserAgent: true,
      now,
      secret,
    })

    expect(headers.get("cookie")).toBe("better-auth.session_token=redacted")
    expect(headers.get("origin")).toBe("https://app.example.test")
    expect(headers.get("user-agent")).toBe("Harness Browser/1.0")
    expect(headers.has("authorization")).toBe(false)
    expect(headers.has("x-api-key")).toBe(false)
    expect(headers.get(trustedIngressClientIpHeader)).toBe("198.51.100.10")
    expect(getVerifiedTrustedIngressClientIp(headers, { now, secret })).toBe("198.51.100.10")
  })

  it("does not sign invalid IPs or copy cookies when disabled", () => {
    const headers = createServerApiRequestHeaders(
      new Headers({
        cookie: "better-auth.session_token=redacted",
        "x-vercel-forwarded-for": "198.51.100.10, 203.0.113.20",
      }),
      {
        clientIp: "198.51.100.10, 203.0.113.20",
        includeCookie: false,
        now,
        secret,
      }
    )

    expect(headers.has("cookie")).toBe(false)
    expect(headers.has(trustedIngressClientIpHeader)).toBe(false)
  })
})
