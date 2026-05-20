import type { ApiActorContext } from "@repo/auth"
import { Result } from "better-result"
import { describe, expect, it, vi } from "vitest"

import { createApiApp } from "./app.js"
import { apiKeyHeaderName } from "./middleware/api-key-auth.js"
import {
  ProjectNotFoundError,
  type ProjectResponse,
  type ProjectsService,
} from "./modules/projects/index.js"

const projectActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const projectResponse = {
  createdAt: "2026-05-19T00:00:00.000Z",
  description: null,
  id: "project_123",
  name: "Control Plane",
  organizationId: "org_123",
  slug: "control-plane",
  updatedAt: "2026-05-19T00:00:00.000Z",
} satisfies ProjectResponse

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
      authBasePath: "/api/auth",
      module: "identity",
      provider: "better-auth",
      resources: [
        "user",
        "account",
        "session",
        "verification",
        "organization",
        "member",
        "invitation",
        "apikey",
      ],
    })
    expect(response.status).toBe(200)
  })

  it("mounts the Better Auth handler under the auth base path", async () => {
    const app = createApiApp({
      authRequestHandler: (request) =>
        Response.json({
          method: request.method,
          pathname: new URL(request.url).pathname,
        }),
    })
    const response = await app.request("/api/auth/ok")

    await expect(response.json()).resolves.toEqual({
      method: "GET",
      pathname: "/api/auth/ok",
    })
    expect(response.status).toBe(200)
  })

  it("returns API key actor context for any valid API key", async () => {
    const app = createApiApp({
      verifyApiKey: async ({ key }) =>
        key === "valid-key"
          ? {
              actorType: "api_key",
              apiKeyId: "key_123",
              configId: "user_dev",
              environment: "dev",
              organizationId: null,
              permissions: {
                member: ["read"],
              },
            }
          : null,
    })
    const response = await app.request("/identity/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      actorType: "api_key",
      apiKeyId: "key_123",
      configId: "user_dev",
      environment: "dev",
      organizationId: null,
      permissions: {
        member: ["read"],
      },
    })
    expect(response.status).toBe(200)
  })

  it("rejects missing and invalid API keys for API key context", async () => {
    const app = createApiApp({
      verifyApiKey: async () => null,
    })
    const missingResponse = await app.request("/identity/api-key/context")
    const invalidResponse = await app.request("/identity/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "invalid-key",
      },
    })

    await expect(missingResponse.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(missingResponse.status).toBe(401)
    await expect(invalidResponse.json()).resolves.toEqual({
      code: "API_KEY_INVALID",
      error: "Invalid API key.",
    })
    expect(invalidResponse.status).toBe(401)
  })

  it("routes project requests through API key auth and the injected service", async () => {
    const projectsService = createProjectsServiceStub()
    const app = createApiApp({
      projectsService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? projectActor : null),
    })
    const listResponse = await app.request("/projects?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const createResponse = await app.request("/projects", {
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

    await expect(listResponse.json()).resolves.toEqual({
      projects: [projectResponse],
      total: 1,
    })
    expect(listResponse.status).toBe(200)
    expect(projectsService.listProjects).toHaveBeenCalledWith(projectActor, {
      organizationId: "org_123",
    })
    await expect(createResponse.json()).resolves.toEqual(projectResponse)
    expect(createResponse.status).toBe(201)
    expect(projectsService.createProject).toHaveBeenCalledWith(projectActor, {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
  })

  it("rejects project writes without write permissions", async () => {
    const projectsService = createProjectsServiceStub()
    const app = createApiApp({
      projectsService,
      verifyApiKey: async () => ({
        ...projectActor,
        permissions: {
          organization: ["read"],
        },
      }),
    })
    const response = await app.request("/projects", {
      body: JSON.stringify({
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      }),
      headers: {
        [apiKeyHeaderName]: "read-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(projectsService.createProject).not.toHaveBeenCalled()
  })

  it("maps project service errors to API error responses", async () => {
    const projectsService = createProjectsServiceStub({
      getProject: vi.fn<ProjectsService["getProject"]>(async () =>
        Result.err(new ProjectNotFoundError({ projectId: "project_missing" }))
      ),
    })
    const app = createApiApp({
      projectsService,
      verifyApiKey: async () => projectActor,
    })
    const response = await app.request("/projects/project_missing", {
      headers: {
        [apiKeyHeaderName]: "read-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "PROJECT_NOT_FOUND",
      error: "Project not found.",
    })
    expect(response.status).toBe(404)
  })

  it("rejects empty project update requests before service dispatch", async () => {
    const projectsService = createProjectsServiceStub()
    const app = createApiApp({
      projectsService,
      verifyApiKey: async () => projectActor,
    })
    const response = await app.request("/projects/project_123", {
      body: JSON.stringify({}),
      headers: {
        [apiKeyHeaderName]: "write-key",
        "content-type": "application/json",
      },
      method: "PATCH",
    })

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "At least one project field must be provided.",
          path: [],
        },
      ],
      error: "Validation failed",
    })
    expect(response.status).toBe(400)
    expect(projectsService.updateProject).not.toHaveBeenCalled()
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
      code: "NOT_FOUND",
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
    expect(document.paths["/identity"] ?? document.paths["/identity/"]).toBeDefined()
    const projectsPath = document.paths["/projects"] ?? document.paths["/projects/"]

    expect(projectsPath).toBeDefined()
    expect(projectsPath.get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(projectsPath.post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/projects/{projectId}"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.components.securitySchemes.ApiKeyAuth).toEqual({
      in: "header",
      name: "x-api-key",
      type: "apiKey",
    })
    expect(document.components.schemas.ApiErrorCode.enum).toContain("API_KEY_INVALID")
    expect(document.components.schemas.ErrorResponse.required).toEqual(["code", "error"])
    expect(document.paths["/identity/api-key/context"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
  })
})

function createProjectsServiceStub(overrides: Partial<ProjectsService> = {}): ProjectsService {
  return {
    createProject: vi.fn<ProjectsService["createProject"]>(async () => Result.ok(projectResponse)),
    deleteProject: vi.fn<ProjectsService["deleteProject"]>(async () =>
      Result.ok({
        deleted: true,
        projectId: "project_123",
      })
    ),
    getProject: vi.fn<ProjectsService["getProject"]>(async () => Result.ok(projectResponse)),
    listProjects: vi.fn<ProjectsService["listProjects"]>(async () =>
      Result.ok({
        projects: [projectResponse],
        total: 1,
      })
    ),
    updateProject: vi.fn<ProjectsService["updateProject"]>(async () => Result.ok(projectResponse)),
    ...overrides,
  }
}
