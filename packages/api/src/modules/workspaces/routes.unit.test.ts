import { OpenAPIHono } from "@hono/zod-openapi"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import type { ApiActorContext } from "@repo/auth"
import {
  createWorkspacesService,
  type WorkspaceActorContext,
  type WorkspaceRecord,
  type WorkspacesService,
} from "@repo/workspaces"
import { buildWorkspaceActorContext, buildWorkspaceRecord } from "@repo/workspaces/testing"
import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createWorkspaceRoutes } from "./routes.js"
import type { WorkspaceResponse } from "./schemas.js"

const validApiActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
    workspace: ["create", "delete", "read", "update"],
  },
} satisfies ApiActorContext
const organizationOnlyApiActor = {
  ...validApiActor,
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext
const workspaceActor = buildWorkspaceActorContext({
  authorization: createExpectedWorkspaceAuthorization(validApiActor),
})

describe("workspaces routes", () => {
  it("returns workspaces from the service", async () => {
    const service = createWorkspacesServiceStub()
    const app = createTestWorkspaceApp({
      service,
      verifyApiKey: async () => validApiActor,
    })

    const response = await app.request("/", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      workspaces: [buildWorkspaceResponse()],
      total: 1,
    })
    expect(response.status).toBe(200)
    expect(service.listWorkspacesEffect).toHaveBeenCalledWith(workspaceActor, {})
  })

  it("creates workspaces through the service", async () => {
    const service = createWorkspacesServiceStub()
    const app = createTestWorkspaceApp({
      service,
      verifyApiKey: async () => validApiActor,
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

    await expect(response.json()).resolves.toEqual(buildWorkspaceResponse())
    expect(response.status).toBe(201)
    expect(service.createWorkspaceEffect).toHaveBeenCalledWith(workspaceActor, {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
  })

  it("denies organization-only API keys before workspace creation", async () => {
    const app = createTestWorkspaceApp({
      service: createWorkspacesService(),
      verifyApiKey: async () => organizationOnlyApiActor,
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

    await expect(response.json()).resolves.toEqual({
      code: "WORKSPACE_ACCESS_DENIED",
      error: "API key is missing required permission workspace:create.",
    })
    expect(response.status).toBe(403)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createWorkspacesServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validApiActor)
    const app = createTestWorkspaceApp({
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
    expect(service.listWorkspacesEffect).not.toHaveBeenCalled()
  })
})

function createTestWorkspaceApp(options: Parameters<typeof createWorkspaceRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createWorkspaceRoutes(options))

  return app
}

function createWorkspacesServiceStub(
  overrides: Partial<WorkspacesService> = {}
): WorkspacesService {
  const workspace = buildWorkspaceRecord()

  return {
    createWorkspaceEffect:
      overrides.createWorkspaceEffect ??
      vi.fn<WorkspacesService["createWorkspaceEffect"]>(() => Effect.succeed(workspace)),
    deleteWorkspaceEffect:
      overrides.deleteWorkspaceEffect ??
      vi.fn<WorkspacesService["deleteWorkspaceEffect"]>((_actor, input) =>
        Effect.succeed({
          deleted: true,
          workspaceId: input.workspaceId,
        })
      ),
    getWorkspaceEffect:
      overrides.getWorkspaceEffect ??
      vi.fn<WorkspacesService["getWorkspaceEffect"]>(() => Effect.succeed(workspace)),
    listWorkspacesEffect:
      overrides.listWorkspacesEffect ??
      vi.fn<WorkspacesService["listWorkspacesEffect"]>(() =>
        Effect.succeed({
          workspaces: [workspace],
          total: 1,
        })
      ),
    updateWorkspaceEffect:
      overrides.updateWorkspaceEffect ??
      vi.fn<WorkspacesService["updateWorkspaceEffect"]>(() => Effect.succeed(workspace)),
  }
}

function createExpectedWorkspaceAuthorization(
  actor: ApiActorContext
): WorkspaceActorContext["authorization"] {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["read", "write"], resource: "organization" },
      { permissions: ["create", "delete", "read", "update"], resource: "workspace" },
    ],
  }
}

function buildWorkspaceResponse(overrides: Partial<WorkspaceResponse> = {}): WorkspaceResponse {
  return serializeWorkspaceResponse(buildWorkspaceRecord(), overrides)
}

function serializeWorkspaceResponse(
  record: WorkspaceRecord,
  overrides: Partial<WorkspaceResponse> = {}
): WorkspaceResponse {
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
