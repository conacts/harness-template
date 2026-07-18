import { OpenAPIHono } from "@hono/zod-openapi"
import {
  SessionMembershipInactiveError,
  SessionOrganizationMismatchError,
  SessionUnauthenticatedError,
  type ApplicationSessionContext,
  type ApplicationSessionContextResolver,
  type ApiActorContext,
  type SessionActorResolver,
  type UserActorContext,
} from "@repo/auth"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createIdentityRoutes } from "./routes.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read"],
  },
} satisfies ApiActorContext
const validSessionActor = {
  actorType: "user",
  membership: {
    id: "member_123",
    role: "member",
  },
  organizationId: "org_123",
  permissions: {
    organization: ["read"],
    workspace: ["read"],
  },
  userId: "user_123",
} satisfies UserActorContext
const validApplicationContext = {
  actor: validSessionActor,
  activeOrganization: {
    id: "org_123",
    logo: null,
    name: "Harness Operations",
    slug: "harness-operations",
  },
  organizations: [
    {
      id: "org_123",
      logo: null,
      name: "Harness Operations",
      slug: "harness-operations",
    },
  ],
  user: {
    email: "member@example.test",
    id: "user_123",
    image: null,
    name: "Harness Member",
  },
} satisfies ApplicationSessionContext

describe("identity routes", () => {
  it("returns identity metadata from the identity service", async () => {
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      service: {
        getOverview: () => ({
          authBasePath: "/custom/auth",
          module: "identity",
          provider: "better-auth",
          resources: ["user", "organization", "apikey"],
        }),
      },
      verifyApiKey: async () => null,
    })

    const response = await app.request("/")

    await expect(response.json()).resolves.toEqual({
      authBasePath: "/custom/auth",
      module: "identity",
      provider: "better-auth",
      resources: ["user", "organization", "apikey"],
    })
    expect(response.status).toBe(200)
  })

  it("returns normalized actor context for valid API keys", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      verifyApiKey,
    })

    const response = await app.request("/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual(validActor)
    expect(response.status).toBe(200)
    expect(verifyApiKey).toHaveBeenCalledWith({
      configId: undefined,
      key: "valid-key",
    })
  })

  it("rejects missing and invalid API keys", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => null)
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      verifyApiKey,
    })

    const missingResponse = await app.request("/api-key/context")

    await expect(missingResponse.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(missingResponse.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()

    const invalidResponse = await app.request("/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "invalid-key",
      },
    })

    await expect(invalidResponse.json()).resolves.toEqual({
      code: "API_KEY_INVALID",
      error: "Invalid API key.",
    })
    expect(invalidResponse.status).toBe(401)
    expect(verifyApiKey).toHaveBeenCalledWith({
      configId: undefined,
      key: "invalid-key",
    })
  })

  it("returns normalized context for a valid browser session", async () => {
    const resolveSessionActor = vi.fn<SessionActorResolver>(async () => validSessionActor)
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      resolveSessionActor,
      verifyApiKey: async () => null,
    })

    const response = await app.request("/session/context?organizationId=org_123", {
      headers: {
        cookie: "better-auth.session_token=redacted",
      },
    })

    await expect(response.json()).resolves.toEqual(validSessionActor)
    expect(response.status).toBe(200)
    expect(resolveSessionActor).toHaveBeenCalledWith({
      cookie: "better-auth.session_token=redacted",
      organizationId: "org_123",
      permissions: undefined,
    })
  })

  it("maps unauthenticated and wrong-organization session outcomes", async () => {
    const resolveSessionActor = vi
      .fn<SessionActorResolver>()
      .mockRejectedValueOnce(new SessionUnauthenticatedError())
      .mockRejectedValueOnce(
        new SessionOrganizationMismatchError({
          activeOrganizationId: "org_123",
          requestedOrganizationId: "org_other",
        })
      )
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      resolveSessionActor,
      verifyApiKey: async () => null,
    })

    const unauthenticated = await app.request("/session/context")
    const wrongOrganization = await app.request("/session/context?organizationId=org_other", {
      headers: {
        cookie: "better-auth.session_token=redacted",
      },
    })

    await expect(unauthenticated.json()).resolves.toEqual({
      code: "SESSION_UNAUTHENTICATED",
      error: "Valid browser session required.",
    })
    expect(unauthenticated.status).toBe(401)
    await expect(wrongOrganization.json()).resolves.toEqual({
      code: "SESSION_ORGANIZATION_MISMATCH",
      error: "Requested organization does not match the browser session.",
    })
    expect(wrongOrganization.status).toBe(403)
  })

  it("returns the application identity and authorized organization context", async () => {
    const resolveApplicationSessionContext = vi.fn<ApplicationSessionContextResolver>(
      async () => validApplicationContext
    )
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      resolveApplicationSessionContext,
      verifyApiKey: async () => null,
    })

    const response = await app.request("/session/application-context", {
      headers: {
        cookie: "better-auth.session_token=redacted",
      },
    })

    await expect(response.json()).resolves.toEqual(validApplicationContext)
    expect(response.status).toBe(200)
    expect(resolveApplicationSessionContext).toHaveBeenCalledWith({
      cookie: "better-auth.session_token=redacted",
    })
  })

  it("maps application-context authentication and membership failures", async () => {
    const resolveApplicationSessionContext = vi
      .fn<ApplicationSessionContextResolver>()
      .mockRejectedValueOnce(new SessionUnauthenticatedError())
      .mockRejectedValueOnce(
        new SessionMembershipInactiveError({
          organizationId: "org_stale",
          userId: "user_123",
        })
      )
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      resolveApplicationSessionContext,
      verifyApiKey: async () => null,
    })

    const unauthenticated = await app.request("/session/application-context")
    const unauthorized = await app.request("/session/application-context", {
      headers: {
        cookie: "better-auth.session_token=redacted",
      },
    })

    expect(unauthenticated.status).toBe(401)
    await expect(unauthenticated.json()).resolves.toMatchObject({
      code: "SESSION_UNAUTHENTICATED",
    })
    expect(unauthorized.status).toBe(403)
    await expect(unauthorized.json()).resolves.toMatchObject({
      code: "SESSION_MEMBERSHIP_INACTIVE",
    })
  })
})

type CreateTestIdentityAppOptions = Omit<
  Parameters<typeof createIdentityRoutes>[0],
  "resolveApplicationSessionContext" | "resolveSessionActor"
> & {
  resolveApplicationSessionContext?: ApplicationSessionContextResolver
  resolveSessionActor?: SessionActorResolver
}

function createTestIdentityApp(options: CreateTestIdentityAppOptions) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route(
    "/",
    createIdentityRoutes({
      ...options,
      resolveApplicationSessionContext:
        options.resolveApplicationSessionContext ??
        (async () => {
          throw new SessionUnauthenticatedError()
        }),
      resolveSessionActor:
        options.resolveSessionActor ??
        (async () => {
          throw new SessionUnauthenticatedError()
        }),
    })
  )

  return app
}
