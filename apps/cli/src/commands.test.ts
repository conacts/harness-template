import { describe, expect, it } from "vitest"

import { runHealth, runReady } from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

describe("CLI command handlers", () => {
  it("uses the portless API URL by default", async () => {
    const result = await runHealth({
      env,
      fetch: async () =>
        Response.json({
          ok: true,
          service: "api",
        }),
    })

    expect(result).toMatchObject({
      ok: true,
      target: "https://api.example.test/health",
    })
  })

  it("can target the direct API URL", async () => {
    const result = await runReady({
      direct: true,
      env,
      fetch: async () =>
        Response.json({
          database: {
            ok: true,
          },
          ok: true,
        }),
    })

    expect(result).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/ready",
    })
  })
})
