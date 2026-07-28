import { OpenAPIHono } from "@hono/zod-openapi"
import { describe, expect, it, vi } from "vitest"
import { Effect } from "effect"

import { errorHandler } from "../../middleware/error-handler.js"

import { createCronRoutes, type CreateCronRoutesOptions } from "./routes.js"
import type { CronService, OrganizationDigestWorkflowStarter } from "./service.js"

describe("cron routes", () => {
  it("rejects requests without the cron secret bearer token", async () => {
    const service = createCronServiceStub()
    const app = createApiTestApp({
      cronSecret: "cron_secret_123",
      service,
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
    const app = createApiTestApp({
      cronSecret: "cron_secret_123",
      service,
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
    const app = createApiTestApp({
      service,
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

  it("fails loudly when the workflow starter is not configured", async () => {
    const app = createApiTestApp({
      cronSecret: "cron_secret_123",
    })

    const response = await app.request("/api/cron/organization-digest", {
      headers: {
        authorization: "Bearer cron_secret_123",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "CRON_WORKFLOW_STARTER_MISSING",
      error: "Cron workflow starter is not configured.",
    })
    expect(response.status).toBe(500)
  })

  it("accepts authorized organization digest triggers", async () => {
    const workflows = {
      startOrganizationDigest: vi.fn<OrganizationDigestWorkflowStarter["startOrganizationDigest"]>(
        async () => ({
          runId: "run_123",
        })
      ),
    }
    const app = createApiTestApp({
      cronSecret: "cron_secret_123",
      workflows,
    })

    const response = await app.request("/api/cron/organization-digest", {
      headers: {
        authorization: "Bearer cron_secret_123",
      },
    })

    await expect(response.json()).resolves.toEqual({
      job: "organization-digest",
      ok: true,
      status: "started",
      workflowRunId: "run_123",
    })
    expect(response.status).toBe(202)
    expect(workflows.startOrganizationDigest).toHaveBeenCalledOnce()
    const startInput = workflows.startOrganizationDigest.mock.calls[0]?.[0]
    expect(startInput?.trigger).toBe("cron")
    expect(typeof startInput?.requestedAt).toBe("string")
  })
})

function createApiTestApp(options: CreateCronRoutesOptions = {}) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/api/cron", createCronRoutes(options))

  return app
}

function createCronServiceStub(): CronService {
  const triggerOrganizationDigest = vi.fn<CronService["triggerOrganizationDigest"]>(async () => ({
    job: "organization-digest",
    ok: true,
    status: "started",
    workflowRunId: "run_123",
  }))

  return {
    triggerOrganizationDigest,
    triggerOrganizationDigestEffect: vi.fn<CronService["triggerOrganizationDigestEffect"]>(() =>
      Effect.promise(() => triggerOrganizationDigest())
    ),
  }
}
