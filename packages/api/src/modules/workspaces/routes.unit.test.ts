import { OpenAPIHono } from "@hono/zod-openapi"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import {
  SessionPermissionDeniedError,
  SessionUnauthenticatedError,
  type ApiActorContext,
  type ProductActorContext,
  type SessionActorResolver,
  type UserActorContext,
} from "@repo/auth"
import {
  createNoopWorkspaceQueuePublisher,
  createWorkspacesService,
  type WorkspaceActorContext,
  type WorkspaceRecord,
  type WorkspacesService,
} from "@repo/workspaces"
import {
  buildWorkspaceActorContext,
  buildWorkspaceRecord,
  createInMemoryWorkspaceRepository,
} from "@repo/workspaces/testing"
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
const validSessionActor = {
  actorType: "user",
  membership: {
    id: "member_123",
    role: "admin",
  },
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
    workspace: ["create", "delete", "read", "update"],
  },
  userId: "user_123",
} satisfies UserActorContext
const workspaceActor = buildWorkspaceActorContext({
  authorization: createExpectedWorkspaceAuthorization(validApiActor),
})
const sessionWorkspaceActor = {
  actorId: "user_123",
  actorType: "user",
  authorization: createExpectedWorkspaceAuthorization(validSessionActor),
  organizationId: "org_123",
} satisfies WorkspaceActorContext

const workspaceCapabilityCases = [
  {
    action: "read",
    method: "GET",
    organizationAction: "read",
    path: "/",
    serviceMethod: "listWorkspacesEffect",
    successStatus: 200,
  },
  {
    action: "create",
    body: {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane-created",
    },
    method: "POST",
    organizationAction: "write",
    path: "/",
    serviceMethod: "createWorkspaceEffect",
    successStatus: 201,
  },
  {
    action: "update",
    body: { name: "Updated Control Plane" },
    method: "PATCH",
    organizationAction: "write",
    path: "/workspace_123",
    serviceMethod: "updateWorkspaceEffect",
    successStatus: 200,
  },
  {
    action: "delete",
    method: "DELETE",
    organizationAction: "write",
    path: "/workspace_123",
    serviceMethod: "deleteWorkspaceEffect",
    successStatus: 200,
  },
] as const

describe("workspaces routes", () => {
  it.each(workspaceCapabilityCases)(
    "lets a Settings-composed workspace:$action key reach its route",
    async (capability) => {
      const actor = createWorkspaceCapabilityActor(capability)
      const service = createWorkspacesServiceStub()
      const app = createTestWorkspaceApp({
        service,
        verifyApiKey: async () => actor,
      })

      const response = await app.request(
        capability.path,
        createWorkspaceCapabilityRequest(capability)
      )

      expect(response.status).toBe(capability.successStatus)
      expect(service[capability.serviceMethod]).toHaveBeenCalledOnce()
      expect(service[capability.serviceMethod]).toHaveBeenCalledWith(
        expect.objectContaining({
          authorization: createExpectedWorkspaceAuthorization(actor),
        }),
        expect.anything()
      )
    }
  )

  it.each(workspaceCapabilityCases)(
    "denies workspace:$action when the Settings-created key omits that capability",
    async (capability) => {
      const app = createTestWorkspaceApp({
        service: createAuthorizationEnforcingWorkspacesService(),
        verifyApiKey: async () => createOrganizationPrerequisiteActor(capability),
      })

      const response = await app.request(
        capability.path,
        createWorkspaceCapabilityRequest(capability)
      )

      await expect(response.json()).resolves.toEqual({
        code: "WORKSPACE_ACCESS_DENIED",
        error: `API key is missing required permission workspace:${capability.action}.`,
      })
      expect(response.status).toBe(403)
    }
  )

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

  it("passes a browser session through the same workspace actor contract", async () => {
    const service = createWorkspacesServiceStub()
    const resolveSessionActor = vi.fn<SessionActorResolver>(async () => validSessionActor)
    const app = createTestWorkspaceApp({
      resolveSessionActor,
      service,
      verifyApiKey: async () => null,
    })

    const response = await app.request("/", {
      headers: {
        cookie: "better-auth.session_token=redacted",
      },
    })

    await expect(response.json()).resolves.toEqual({
      workspaces: [buildWorkspaceResponse()],
      total: 1,
    })
    expect(response.status).toBe(200)
    expect(service.listWorkspacesEffect).toHaveBeenCalledWith(sessionWorkspaceActor, {})
    expect(resolveSessionActor).toHaveBeenCalledWith({
      cookie: "better-auth.session_token=redacted",
      organizationId: undefined,
      permissions: {
        organization: ["read"],
      },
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

  it("rejects absent credentials before calling the service", async () => {
    const service = createWorkspacesServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validApiActor)
    const app = createTestWorkspaceApp({
      service,
      verifyApiKey,
    })

    const response = await app.request("/")

    await expect(response.json()).resolves.toEqual({
      code: "SESSION_UNAUTHENTICATED",
      error: "Valid browser session required.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.listWorkspacesEffect).not.toHaveBeenCalled()
  })

  it("preserves explicit API key failures instead of falling through to a session", async () => {
    const service = createWorkspacesServiceStub()
    const resolveSessionActor = vi.fn<SessionActorResolver>(async () => validSessionActor)
    const app = createTestWorkspaceApp({
      resolveSessionActor,
      service,
      verifyApiKey: async () => validApiActor,
    })

    const response = await app.request("/", {
      headers: {
        [apiKeyHeaderName]: "   ",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(resolveSessionActor).not.toHaveBeenCalled()
    expect(service.listWorkspacesEffect).not.toHaveBeenCalled()
  })

  it("denies session permission and target-organization mismatches before persistence", async () => {
    const permissionDeniedService = createWorkspacesServiceStub()
    const permissionDeniedApp = createTestWorkspaceApp({
      resolveSessionActor: async () => {
        throw new SessionPermissionDeniedError()
      },
      service: permissionDeniedService,
      verifyApiKey: async () => null,
    })

    const permissionDenied = await permissionDeniedApp.request("/", {
      body: JSON.stringify({
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=redacted",
      },
      method: "POST",
    })

    await expect(permissionDenied.json()).resolves.toEqual({
      code: "SESSION_PERMISSION_DENIED",
      error: "Browser session is missing required permissions.",
    })
    expect(permissionDenied.status).toBe(403)
    expect(permissionDeniedService.createWorkspaceEffect).not.toHaveBeenCalled()

    const wrongOrganizationApp = createTestWorkspaceApp({
      resolveSessionActor: async () => validSessionActor,
      service: createWorkspacesService(),
      verifyApiKey: async () => null,
    })
    const wrongOrganization = await wrongOrganizationApp.request("/", {
      body: JSON.stringify({
        name: "Outside Control Plane",
        organizationId: "org_other",
        slug: "outside-control-plane",
      }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=redacted",
      },
      method: "POST",
    })

    await expect(wrongOrganization.json()).resolves.toEqual({
      code: "WORKSPACE_ORGANIZATION_FORBIDDEN",
      error:
        "Workspace operations require an organization-scoped actor for the requested organization.",
    })
    expect(wrongOrganization.status).toBe(403)
  })
})

type CreateTestWorkspaceAppOptions = Omit<
  Parameters<typeof createWorkspaceRoutes>[0],
  "resolveSessionActor"
> & {
  resolveSessionActor?: SessionActorResolver
}

function createTestWorkspaceApp(options: CreateTestWorkspaceAppOptions) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route(
    "/",
    createWorkspaceRoutes({
      ...options,
      resolveSessionActor:
        options.resolveSessionActor ??
        (async () => {
          throw new SessionUnauthenticatedError()
        }),
    })
  )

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
    getWorkspaceSummaryEffect:
      overrides.getWorkspaceSummaryEffect ??
      vi.fn<WorkspacesService["getWorkspaceSummaryEffect"]>(() =>
        Effect.succeed({
          workspaces: [workspace],
          total: 1,
        })
      ),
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
  actor: ProductActorContext
): WorkspaceActorContext["authorization"] {
  const permissionGrants = Object.entries(actor.permissions)
    .map(([resource, permissions]) => ({
      permissions: [...new Set(permissions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))

  if (actor.actorType === "user") {
    return {
      actor: {
        organizationId: actor.organizationId,
        type: "user",
        userId: actor.userId,
      },
      permissionGrants,
    }
  }

  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants,
  }
}

function createWorkspaceCapabilityActor(
  capability: (typeof workspaceCapabilityCases)[number]
): ApiActorContext {
  return {
    ...validApiActor,
    permissions: {
      organization: [capability.organizationAction],
      workspace: [capability.action],
    },
  }
}

function createOrganizationPrerequisiteActor(
  capability: (typeof workspaceCapabilityCases)[number]
): ApiActorContext {
  return {
    ...validApiActor,
    permissions: {
      organization: [capability.organizationAction],
    },
  }
}

function createWorkspaceCapabilityRequest(
  capability: (typeof workspaceCapabilityCases)[number]
): RequestInit {
  return {
    ...(Reflect.has(capability, "body")
      ? {
          body: JSON.stringify(Reflect.get(capability, "body")),
          headers: {
            [apiKeyHeaderName]: "settings-created-key",
            "content-type": "application/json",
          },
        }
      : {
          headers: {
            [apiKeyHeaderName]: "settings-created-key",
          },
        }),
    method: capability.method,
  }
}

function createAuthorizationEnforcingWorkspacesService() {
  const auditRepository = createMemoryAuditEventRepository()
  const { repository } = createInMemoryWorkspaceRepository([
    buildWorkspaceRecord({ id: "workspace_123", organizationId: "org_123" }),
  ])

  return createWorkspacesService({
    audit: createAuditService({ getRepository: () => auditRepository }),
    getRepository: () => repository,
    queuePublisher: createNoopWorkspaceQueuePublisher(),
  })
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
