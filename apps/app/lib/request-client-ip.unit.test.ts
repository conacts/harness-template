import { describe, expect, it } from "vitest"

import { resolveServerRequestClientIp } from "./request-client-ip.server.js"

describe("server request client identity", () => {
  it.each([
    ["198.51.100.10", "198.51.100.10"],
    ["2001:0db8:0000:0000:0000:0000:0000:0001", "2001:db8::1"],
    ["198.51.100.10, 203.0.113.20", undefined],
    ["not-an-ip", undefined],
  ])("resolves Vercel's platform identity %s", (value, expected) => {
    expect(
      resolveServerRequestClientIp(new Headers({ "x-vercel-forwarded-for": value }), "vercel")
    ).toBe(expected)
  })

  it.each(["local", "self-hosted"] as const)(
    "does not discover a platform header in the %s runtime",
    (runtime) => {
      const headers = new Headers({
        "x-forwarded-for": "198.51.100.10",
        "x-vercel-forwarded-for": "198.51.100.11",
      })

      expect(resolveServerRequestClientIp(headers, runtime)).toBeUndefined()
    }
  )
})
