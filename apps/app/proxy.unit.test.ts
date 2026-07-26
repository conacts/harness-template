import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const deploymentRuntime = vi.hoisted(() => ({ kind: "self-hosted" }))
const appEnv = vi.hoisted(() => ({
  NEXT_PUBLIC_APP_URL: "http://staging.local:4100",
  NEXT_PUBLIC_GA_MEASUREMENT_ID: undefined,
  NODE_ENV: "production",
}))

vi.mock("./env", () => ({
  deploymentRuntime,
  env: appEnv,
}))

import { proxy } from "./proxy"

describe("app proxy transport security", () => {
  beforeEach(() => {
    deploymentRuntime.kind = "self-hosted"
    appEnv.NEXT_PUBLIC_APP_URL = "http://staging.local:4100"
  })

  it("does not emit HSTS for direct self-hosted HTTP with a spoofed forwarded protocol", () => {
    const response = proxy(
      new NextRequest("http://staging.local:4100/", {
        headers: { "x-forwarded-proto": "https" },
      })
    )

    expect(response.headers.has("strict-transport-security")).toBe(false)
  })

  it("emits HSTS for a configured self-hosted HTTPS origin behind an HTTP proxy hop", () => {
    appEnv.NEXT_PUBLIC_APP_URL = "https://staging.example.test"
    const response = proxy(new NextRequest("http://app:3000/"))

    expect(response.headers.get("strict-transport-security")).toContain("max-age=")
  })

  it("uses the actual request protocol outside self-hosted deployments", () => {
    deploymentRuntime.kind = "local"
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
