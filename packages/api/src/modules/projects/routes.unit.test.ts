import { OpenAPIHono } from "@hono/zod-openapi"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createProjectRoutes } from "./routes.js"
import type { ProjectResponse } from "./schemas.js"
import type { ProjectsService } from "./service.js"
import { buildProjectActorContext, buildProjectRecord } from "./testing/index.js"

const validActor = buildProjectActorContext()

describe("projects routes", () => {
  it("returns projects from the service", async () => {
    const service = createProjectsServiceStub()
    const app = createTestProjectApp({
      service,
      verifyApiKey: async () => validActor,
    })

    const response = await app.request("/", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      projects: [buildProjectResponse()],
      total: 1,
    })
    expect(response.status).toBe(200)
    expect(service.listProjectsEffect).toHaveBeenCalledWith(validActor, {})
  })

  it("creates projects through the service", async () => {
    const service = createProjectsServiceStub()
    const app = createTestProjectApp({
      service,
      verifyApiKey: async () => validActor,
    })

    const response = await app.request("/", {
      body: JSON.stringify({
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildProjectResponse())
    expect(response.status).toBe(201)
    expect(service.createProjectEffect).toHaveBeenCalledWith(validActor, {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createProjectsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestProjectApp({
      service,
      verifyApiKey,
    })

    const response = await app.request("/")

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.listProjectsEffect).not.toHaveBeenCalled()
  })
})

function createTestProjectApp(options: Parameters<typeof createProjectRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createProjectRoutes(options))

  return app
}

function createProjectsServiceStub(overrides: Partial<ProjectsService> = {}): ProjectsService {
  const project = buildProjectResponse()

  return {
    createProjectEffect:
      overrides.createProjectEffect ??
      vi.fn<ProjectsService["createProjectEffect"]>(() => Effect.succeed(project)),
    deleteProjectEffect:
      overrides.deleteProjectEffect ??
      vi.fn<ProjectsService["deleteProjectEffect"]>((_actor, input) =>
        Effect.succeed({
          deleted: true,
          projectId: input.projectId,
        })
      ),
    getProjectEffect:
      overrides.getProjectEffect ??
      vi.fn<ProjectsService["getProjectEffect"]>(() => Effect.succeed(project)),
    listProjectsEffect:
      overrides.listProjectsEffect ??
      vi.fn<ProjectsService["listProjectsEffect"]>(() =>
        Effect.succeed({
          projects: [project],
          total: 1,
        })
      ),
    updateProjectEffect:
      overrides.updateProjectEffect ??
      vi.fn<ProjectsService["updateProjectEffect"]>(() => Effect.succeed(project)),
  }
}

function buildProjectResponse(overrides: Partial<ProjectResponse> = {}): ProjectResponse {
  const record = buildProjectRecord()

  return {
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    name: record.name,
    organizationId: record.organizationId,
    slug: record.slug,
    updatedAt: record.updatedAt.toISOString(),
    ...overrides,
  }
}
