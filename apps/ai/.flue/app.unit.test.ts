import { describe, expect, it } from "vitest"

import app from "./app.js"

describe("AI app routes", () => {
  it("serves health without loading a runtime facade", async () => {
    const response = await app.request("/health")

    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: "ai",
    })
    expect(response.status).toBe(200)
  })

  it("does not mount Flue native run routes at the product root", async () => {
    const response = await app.request("/runs/flue_run_123")

    await expect(response.json()).resolves.toEqual({
      code: "AI_ROUTE_NOT_FOUND",
      error: "The requested AI route does not exist.",
    })
    expect(response.status).toBe(404)
  })
})
