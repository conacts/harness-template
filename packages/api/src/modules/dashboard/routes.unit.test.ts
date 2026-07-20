import { OpenAPIHono } from "@hono/zod-openapi"
import {
  SessionPermissionDeniedError,
  SessionUnauthenticatedError,
  type ApiActorContext,
  type SessionActorResolver,
  type UserActorContext,
} from "@repo/auth"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { DashboardReadError } from "./errors.js"
import { createDashboardRoutes } from "./routes.js"
import type { DashboardResponse } from "./schemas.js"
import type { DashboardService } from "./service.js"

const sessionActor = {
  actorType: "user",
  membership: { id: "member_123", role: "admin" },
  organizationId: "org_123",
  permissions: { organization: ["read"], workspace: ["read"] },
  userId: "user_123",
} satisfies UserActorContext
const apiActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: { organization: ["read"], workspace: ["read"] },
} satisfies ApiActorContext

describe("dashboard routes", () => {
  it("returns the browser actor's organization dashboard", async () => {
    const service = createDashboardServiceStub()
    const resolveSessionActor = vi.fn<SessionActorResolver>(async () => sessionActor)
    const app = createTestDashboardApp({ resolveSessionActor, service })

    const response = await app.request("/", {
      headers: { cookie: "better-auth.session_token=redacted" },
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual(buildDashboardResponse())
    expect(resolveSessionActor).toHaveBeenCalledWith({
      cookie: "better-auth.session_token=redacted",
      organizationId: undefined,
      permissions: { organization: ["read"], workspace: ["read"] },
    })
    expect(service.getDashboardEffect).toHaveBeenCalledWith(sessionActor)
  })

  it("supports organization-scoped API keys through the same read model", async () => {
    const service = createDashboardServiceStub()
    const app = createTestDashboardApp({ service, verifyApiKey: async () => apiActor })

    const response = await app.request("/", {
      headers: { [apiKeyHeaderName]: "valid-key" },
    })

    expect(response.status).toBe(200)
    expect(service.getDashboardEffect).toHaveBeenCalledWith(apiActor)
  })

  it.each([
    [new SessionUnauthenticatedError(), 401, "SESSION_UNAUTHENTICATED"],
    [new SessionPermissionDeniedError(), 403, "SESSION_PERMISSION_DENIED"],
  ] as const)(
    "rejects session failures before reading dashboard data",
    async (error, status, code) => {
      const service = createDashboardServiceStub()
      const app = createTestDashboardApp({
        resolveSessionActor: async () => {
          throw error
        },
        service,
      })

      const response = await app.request("/")

      expect(response.status).toBe(status)
      await expect(response.json()).resolves.toMatchObject({ code })
      expect(service.getDashboardEffect).not.toHaveBeenCalled()
    }
  )

  it("maps typed dependency failures without leaking their cause", async () => {
    const app = createTestDashboardApp({
      resolveSessionActor: async () => sessionActor,
      service: createDashboardServiceStub({
        getDashboardEffect: () =>
          Effect.fail(
            new DashboardReadError({
              cause: new Error("database host is secret"),
              operation: "listRecentAuditEvents",
            })
          ),
      }),
    })

    const response = await app.request("/", {
      headers: { cookie: "better-auth.session_token=redacted" },
    })

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      code: "DASHBOARD_READ_FAILED",
      error: "Dashboard data could not be read.",
    })
  })
})

function createTestDashboardApp(
  options: Partial<Parameters<typeof createDashboardRoutes>[0]> & {
    readonly service: DashboardService
  }
) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route(
    "/",
    createDashboardRoutes({
      resolveSessionActor:
        options.resolveSessionActor ??
        (async () => {
          throw new SessionUnauthenticatedError()
        }),
      service: options.service,
      verifyApiKey: options.verifyApiKey ?? (async () => null),
    })
  )

  return app
}

function createDashboardServiceStub(overrides: Partial<DashboardService> = {}): DashboardService {
  return {
    getDashboardEffect: vi.fn<DashboardService["getDashboardEffect"]>(() =>
      Effect.succeed(buildDashboardResponse())
    ),
    ...overrides,
  }
}

function buildDashboardResponse(overrides: Partial<DashboardResponse> = {}): DashboardResponse {
  return {
    membershipRole: "admin",
    organizationId: "org_123",
    recentActivity: [],
    setupState: "needs_workspace",
    workspaces: { recent: [], total: 0 },
    ...overrides,
  }
}
