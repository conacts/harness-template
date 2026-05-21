import type { ApiActorContext } from "@repo/auth"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { createApiApp } from "./app.js"
import { apiKeyHeaderName } from "./middleware/api-key-auth.js"
import { type DocumentResponse, type DocumentsApiService } from "./modules/documents/index.js"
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

const documentResponse = {
  createdAt: "2026-05-21T00:00:00.000Z",
  createdByUserId: null,
  description: null,
  id: "doc_123",
  organizationId: "org_123",
  sourceType: "pasted_text",
  status: "active",
  title: "Security Policy",
  updatedAt: "2026-05-21T00:00:00.000Z",
} satisfies DocumentResponse

describe("api app", () => {
  it("can be constructed with injected dependencies", () => {
    expect(() =>
      createApiApp({
        checkDatabase: async () => ({ ok: true }),
      })
    ).not.toThrow()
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
    expect(projectsService.listProjectsEffect).toHaveBeenCalledWith(projectActor, {
      organizationId: "org_123",
    })
    await expect(createResponse.json()).resolves.toEqual(projectResponse)
    expect(createResponse.status).toBe(201)
    expect(projectsService.createProjectEffect).toHaveBeenCalledWith(projectActor, {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
  })

  it("mounts document routes through API key auth and the injected service", async () => {
    const documentsService = createDocumentsServiceStub()
    const app = createApiApp({
      documentsService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? projectActor : null),
    })
    const response = await app.request("/documents", {
      body: JSON.stringify({
        organizationId: "org_123",
        title: "Security Policy",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(documentResponse)
    expect(response.status).toBe(201)
    expect(documentsService.createDocumentEffect).toHaveBeenCalledWith(projectActor, {
      organizationId: "org_123",
      title: "Security Policy",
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
    expect(projectsService.createProjectEffect).not.toHaveBeenCalled()
  })

  it("maps project service errors to API error responses", async () => {
    const projectsService = createProjectsServiceStub({
      getProjectEffect: vi.fn<ProjectsService["getProjectEffect"]>(() =>
        Effect.fail(new ProjectNotFoundError({ projectId: "project_missing" }))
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
    expect(projectsService.updateProjectEffect).not.toHaveBeenCalled()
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
    expect(document.paths["/api/cron/organization-digest"]).toBeDefined()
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
    const documentsPath = document.paths["/documents"] ?? document.paths["/documents/"]

    expect(documentsPath).toBeDefined()
    expect(documentsPath.post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/documents/{documentId}/versions/text"].post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(
      document.paths["/documents/versions/{documentVersionId}/parse/text"].post.security
    ).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/documents/versions/{documentVersionId}/chunks"].get.security).toEqual([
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
    createProjectEffect:
      overrides.createProjectEffect ??
      vi.fn<ProjectsService["createProjectEffect"]>(() => Effect.succeed(projectResponse)),
    deleteProjectEffect:
      overrides.deleteProjectEffect ??
      vi.fn<ProjectsService["deleteProjectEffect"]>(() =>
        Effect.succeed({
          deleted: true,
          projectId: "project_123",
        })
      ),
    getProjectEffect:
      overrides.getProjectEffect ??
      vi.fn<ProjectsService["getProjectEffect"]>(() => Effect.succeed(projectResponse)),
    listProjectsEffect:
      overrides.listProjectsEffect ??
      vi.fn<ProjectsService["listProjectsEffect"]>(() =>
        Effect.succeed({
          projects: [projectResponse],
          total: 1,
        })
      ),
    updateProjectEffect:
      overrides.updateProjectEffect ??
      vi.fn<ProjectsService["updateProjectEffect"]>(() => Effect.succeed(projectResponse)),
  }
}

function createDocumentsServiceStub(
  overrides: Partial<DocumentsApiService> = {}
): DocumentsApiService {
  return {
    createDocumentEffect:
      overrides.createDocumentEffect ??
      vi.fn<DocumentsApiService["createDocumentEffect"]>(() => Effect.succeed(documentResponse)),
    createTextVersionEffect:
      overrides.createTextVersionEffect ??
      vi.fn<DocumentsApiService["createTextVersionEffect"]>(() =>
        Effect.die("Unexpected document version creation call.")
      ),
    listChunksEffect:
      overrides.listChunksEffect ??
      vi.fn<DocumentsApiService["listChunksEffect"]>(() =>
        Effect.die("Unexpected document chunk listing call.")
      ),
    parseTextVersionEffect:
      overrides.parseTextVersionEffect ??
      vi.fn<DocumentsApiService["parseTextVersionEffect"]>(() =>
        Effect.die("Unexpected document parsing call.")
      ),
  }
}
