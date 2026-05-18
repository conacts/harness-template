import { describe, expect, it } from "vitest"

import { createApiApp } from "./app.js"

describe("api app", () => {
  it("can be constructed with injected dependencies", () => {
    expect(() =>
      createApiApp({
        checkDatabase: async () => ({ ok: true }),
      })
    ).not.toThrow()
  })

  it("returns a health response", async () => {
    const app = createApiApp()
    const response = await app.request("/health")

    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: "api",
    })
    expect(response.status).toBe(200)
  })

  it("returns the identity module overview", async () => {
    const app = createApiApp()
    const response = await app.request("/identity")

    await expect(response.json()).resolves.toEqual({
      module: "identity",
      resources: ["users", "organizations", "memberships"],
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

  it("returns JSON for missing routes", async () => {
    const app = createApiApp()
    const response = await app.request("/missing")

    await expect(response.json()).resolves.toEqual({
      error: "Not found",
    })
    expect(response.status).toBe(404)
  })

  it("exposes an OpenAPI document", async () => {
    const app = createApiApp()
    const response = await app.request("/openapi.json")
    const document = await response.json()

    expect(response.status).toBe(200)
    expect(document.info.title).toBe("Harness Template API")
    expect(document.paths["/health"]).toBeDefined()
    expect(document.paths["/ready"]).toBeDefined()
    expect(
      document.paths["/identity"] ?? document.paths["/identity/"]
    ).toBeDefined()
    expect(document.paths["/identity/users"]).toBeDefined()
    expect(document.paths["/identity/users/{id}"]).toBeDefined()
    expect(document.paths["/identity/organizations"]).toBeDefined()
    expect(document.paths["/identity/organizations/{id}"]).toBeDefined()
    expect(document.paths["/identity/memberships"]).toBeDefined()
    expect(document.paths["/identity/memberships/{id}"]).toBeDefined()
  })
})
