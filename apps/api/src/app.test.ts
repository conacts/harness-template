import { describe, expect, it } from "vitest"

import { createApiApp } from "./app.js"

describe("api app", () => {
  it("returns a health response", async () => {
    const app = createApiApp()
    const response = await app.request("/health")

    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: "api",
    })
    expect(response.status).toBe(200)
  })

  it("returns readiness when dependencies are available", async () => {
    const app = createApiApp({
      checkDatabase: async () => ({ ok: true }),
    })
    const response = await app.request("/ready")

    await expect(response.json()).resolves.toEqual({
      ok: true,
      database: {
        ok: true,
      },
    })
    expect(response.status).toBe(200)
  })

  it("fails readiness when the database check fails", async () => {
    const app = createApiApp({
      checkDatabase: async () => ({ ok: false, error: "database unavailable" }),
    })
    const response = await app.request("/ready")

    await expect(response.json()).resolves.toEqual({
      ok: false,
      database: {
        ok: false,
        error: "database unavailable",
      },
    })
    expect(response.status).toBe(503)
  })
})
