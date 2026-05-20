import { describe, expect, it, vi } from "vitest"

import { createSystemRoutes } from "./routes.js"
import type { SystemService } from "./service.js"

describe("system routes", () => {
  it("returns health from the system service", async () => {
    const service = createSystemServiceStub()
    const app = createSystemRoutes({
      service,
    })

    const response = await app.request("/health")

    await expect(response.json()).resolves.toEqual({
      ok: true,
      service: "api",
    })
    expect(response.status).toBe(200)
    expect(service.getHealth).toHaveBeenCalledOnce()
  })

  it("returns ready when dependencies are available", async () => {
    const service = createSystemServiceStub({
      getReadiness: vi.fn<SystemService["getReadiness"]>(async () => ({
        database: {
          ok: true,
        },
        ok: true,
      })),
    })
    const app = createSystemRoutes({
      service,
    })

    const response = await app.request("/ready")

    await expect(response.json()).resolves.toEqual({
      database: {
        ok: true,
      },
      ok: true,
    })
    expect(response.status).toBe(200)
    expect(service.getReadiness).toHaveBeenCalledOnce()
  })

  it("returns not-ready status when a dependency report fails", async () => {
    const service = createSystemServiceStub({
      getReadiness: vi.fn<SystemService["getReadiness"]>(async () => ({
        database: {
          error: "database unavailable",
          ok: false,
        },
        ok: false,
      })),
    })
    const app = createSystemRoutes({
      service,
    })

    const response = await app.request("/ready")

    await expect(response.json()).resolves.toEqual({
      database: {
        error: "database unavailable",
        ok: false,
      },
      ok: false,
    })
    expect(response.status).toBe(503)
  })
})

function createSystemServiceStub(overrides: Partial<SystemService> = {}): SystemService {
  return {
    getHealth: vi.fn<SystemService["getHealth"]>(() => ({
      ok: true,
      service: "api",
    })),
    getReadiness: vi.fn<SystemService["getReadiness"]>(async () => ({
      database: {
        ok: true,
      },
      ok: true,
    })),
    ...overrides,
  }
}
