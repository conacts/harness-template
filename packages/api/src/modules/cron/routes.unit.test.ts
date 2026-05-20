import { describe, expect, it, vi } from "vitest"

import { createApiApp } from "../../app.js"

import type { CronService } from "./service.js"

describe("cron routes", () => {
  it("rejects requests without the cron secret bearer token", async () => {
    const service = createCronServiceStub()
    const app = createApiApp({
      cronSecret: "cron_secret_123",
      cronService: service,
    })

    const response = await app.request("/api/cron/organization-digest")

    await expect(response.json()).resolves.toEqual({
      code: "CRON_UNAUTHORIZED",
      error: "Unauthorized cron request.",
    })
    expect(response.status).toBe(401)
    expect(service.triggerOrganizationDigest).not.toHaveBeenCalled()
  })

  it("rejects requests with the wrong cron secret bearer token", async () => {
    const service = createCronServiceStub()
    const app = createApiApp({
      cronSecret: "cron_secret_123",
      cronService: service,
    })

    const response = await app.request("/api/cron/organization-digest", {
      headers: {
        authorization: "Bearer wrong",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "CRON_UNAUTHORIZED",
      error: "Unauthorized cron request.",
    })
    expect(response.status).toBe(401)
    expect(service.triggerOrganizationDigest).not.toHaveBeenCalled()
  })

  it("fails loudly when the cron secret is not configured", async () => {
    const service = createCronServiceStub()
    const app = createApiApp({
      cronService: service,
    })

    const response = await app.request("/api/cron/organization-digest", {
      headers: {
        authorization: "Bearer cron_secret_123",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "CRON_SECRET_MISSING",
      error: "Cron secret is not configured.",
    })
    expect(response.status).toBe(500)
    expect(service.triggerOrganizationDigest).not.toHaveBeenCalled()
  })

  it("accepts authorized organization digest triggers", async () => {
    const service = createCronServiceStub()
    const app = createApiApp({
      cronSecret: "cron_secret_123",
      cronService: service,
    })

    const response = await app.request("/api/cron/organization-digest", {
      headers: {
        authorization: "Bearer cron_secret_123",
      },
    })

    await expect(response.json()).resolves.toEqual({
      job: "organization-digest",
      ok: true,
      status: "accepted",
    })
    expect(response.status).toBe(202)
    expect(service.triggerOrganizationDigest).toHaveBeenCalledOnce()
  })
})

function createCronServiceStub(): CronService {
  return {
    triggerOrganizationDigest: vi.fn<CronService["triggerOrganizationDigest"]>(async () => ({
      job: "organization-digest",
      ok: true,
      status: "accepted",
    })),
  }
}
