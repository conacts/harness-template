import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const deploymentRuntime = vi.hoisted(() => ({ kind: "self-hosted" }))

vi.mock("./env", () => ({
  deploymentRuntime,
  env: {
    NEXT_PUBLIC_GA_MEASUREMENT_ID: undefined,
    NODE_ENV: "production",
  },
}))

import { proxy } from "./proxy"

describe("app proxy transport security", () => {
  beforeEach(() => {
    deploymentRuntime.kind = "self-hosted"
  })

  it("does not emit HSTS for direct self-hosted HTTP with a spoofed forwarded protocol", () => {
    const response = proxy(
      new NextRequest("http://staging.local:4100/", {
        headers: { "x-forwarded-proto": "https" },
      })
    )

    expect(response.headers.has("strict-transport-security")).toBe(false)
  })

  it("emits HSTS when the request URL is actually HTTPS", () => {
    const response = proxy(new NextRequest("https://app.example.test/"))

    expect(response.headers.get("strict-transport-security")).toContain("max-age=")
  })

  it("preserves the Vercel forwarded-protocol behavior", () => {
    deploymentRuntime.kind = "vercel"
    const response = proxy(
      new NextRequest("http://internal.example.test/", {
        headers: { "x-forwarded-proto": "https" },
      })
    )

    expect(response.headers.get("strict-transport-security")).toContain("max-age=")
  })
})
