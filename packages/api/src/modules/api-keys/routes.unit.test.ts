import { ApiKeyNotFoundError, type SessionActorResolver, type UserActorContext } from "@repo/auth"
import type { ManagedApiKey } from "@repo/auth/server"
import { describe, expect, it, vi } from "vitest"

import { createApiApp as createBaseApiApp } from "../../app.js"
import type { OrganizationApiKeyManager } from "./routes.js"

const adminActor: UserActorContext = {
  actorType: "user",
  membership: { id: "member_admin", role: "admin" },
  organizationId: "org_test",
  permissions: { apiKey: ["create", "delete", "read", "update"] },
  userId: "user_admin",
}

const memberActor: UserActorContext = {
  ...adminActor,
  membership: { id: "member_user", role: "member" },
  permissions: { apiKey: ["read"] },
  userId: "user_member",
}

const createApiApp = (options: Parameters<typeof createBaseApiApp>[0] = {}) =>
  createBaseApiApp({
    ...options,
    validateApiKeyMutationOrigin: options.validateApiKeyMutationOrigin ?? (() => true),
  })

describe("organization API key routes", () => {
  it.each([undefined, "https://attacker.example.test"])(
    "rejects a mutation from an untrusted origin: %s",
    async (origin) => {
      const manager = createManager()
      const resolveSessionActor = vi.fn<SessionActorResolver>(async () => adminActor)
      const app = createApiApp({
        logger: false,
        organizationApiKeyManager: manager,
        resolveSessionActor,
        validateApiKeyMutationOrigin: (request) =>
          request.headers.get("origin") === "https://app.example.test",
      })
      const response = await app.request("/api-keys", {
        body: JSON.stringify({
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Denied key",
          permissions: { organization: ["read"] },
        }),
        headers: {
          "content-type": "application/json",
          cookie: "better-auth.session_token=test",
          ...(origin !== undefined && origin.length > 0 ? { origin } : {}),
        },
        method: "POST",
      })

      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toMatchObject({
        code: "SESSION_ORIGIN_DENIED",
      })
      expect(resolveSessionActor).not.toHaveBeenCalled()
      expect(manager.create).not.toHaveBeenCalled()
    }
  )

  it("lists only redacted metadata for the active organization", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => memberActor,
    })
    const response = await app.request("/api-keys", {
      headers: { cookie: "better-auth.session_token=test" },
    })

    expect(response.status).toBe(200)
    const body: unknown = await response.json()
    expect(body).toMatchObject({
      apiKeys: [{ id: "key_test", permissions: { organization: ["read"] } }],
      total: 1,
    })
    expect(JSON.stringify(body)).not.toContain("org_test_secret")
    expect(manager.list).toHaveBeenCalledOnce()
    const listCall = manager.list.mock.calls[0]
    expect(listCall?.[0]).toEqual(memberActor)
    expect(listCall?.[1].headers).toBeInstanceOf(Headers)
  })

  it("returns the raw key only from the creation response", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => adminActor,
    })
    const response = await app.request("/api-keys", {
      body: JSON.stringify({
        configId: "org_test",
        expiresIn: 2_592_000,
        name: "CI key",
        permissions: { organization: ["read"] },
      }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=test",
      },
      method: "POST",
    })

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toMatchObject({
      id: "key_test",
      key: "org_test_secret",
    })
  })

  it("denies member creation before the credential manager runs", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => memberActor,
    })
    const response = await app.request("/api-keys", {
      body: JSON.stringify({
        configId: "org_test",
        expiresIn: 2_592_000,
        name: "Denied key",
        permissions: { organization: ["read"] },
      }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=test",
      },
      method: "POST",
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({ code: "SESSION_PERMISSION_DENIED" })
    expect(manager.create).not.toHaveBeenCalled()
  })

  it("denies member updates and revocation before the credential manager runs", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => memberActor,
    })
    const updateResponse = await app.request("/api-keys/key_test", {
      body: JSON.stringify({ name: "Denied update" }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=test",
      },
      method: "PATCH",
    })
    const revokeResponse = await app.request("/api-keys/key_test/revoke", {
      headers: { cookie: "better-auth.session_token=test" },
      method: "POST",
    })

    expect(updateResponse.status).toBe(403)
    expect(revokeResponse.status).toBe(403)
    expect(manager.update).not.toHaveBeenCalled()
    expect(manager.revoke).not.toHaveBeenCalled()
  })

  it("rejects grants outside the canonical vocabulary before dispatch", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => adminActor,
    })
    const response = await app.request("/api-keys", {
      body: JSON.stringify({
        configId: "org_test",
        expiresIn: 2_592_000,
        name: "Unsupported grant",
        permissions: { document: ["read"] },
      }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=test",
      },
      method: "POST",
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({ code: "VALIDATION_FAILED" })
    expect(manager.create).not.toHaveBeenCalled()
  })

  it("maps cross-organization revoke attempts to not found", async () => {
    const manager = createManager()
    manager.revoke.mockRejectedValueOnce(
      new ApiKeyNotFoundError({
        keyId: "key_other",
      })
    )
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => adminActor,
    })
    const response = await app.request("/api-keys/key_other/revoke", {
      headers: { cookie: "better-auth.session_token=test" },
      method: "POST",
    })

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toMatchObject({
      code: "ORGANIZATION_API_KEY_NOT_FOUND",
    })
  })

  it("updates key settings through the active organization manager", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => adminActor,
    })
    const response = await app.request("/api-keys/key_test", {
      body: JSON.stringify({
        expiresIn: 172_800,
        name: "Renamed key",
        permissions: { workspace: ["read"] },
      }),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=test",
      },
      method: "PATCH",
    })

    expect(response.status).toBe(200)
    expect(manager.update).toHaveBeenCalledOnce()
    const updateCall = manager.update.mock.calls[0]
    expect(updateCall?.[0]).toEqual(adminActor)
    expect(updateCall?.[1]).toEqual({
      expiresIn: 172_800,
      keyId: "key_test",
      name: "Renamed key",
      permissions: { workspace: ["read"] },
    })
    expect(updateCall?.[2].headers).toBeInstanceOf(Headers)
  })

  it("rejects empty updates before the manager runs", async () => {
    const manager = createManager()
    const app = createApiApp({
      logger: false,
      organizationApiKeyManager: manager,
      resolveSessionActor: async () => adminActor,
    })
    const response = await app.request("/api-keys/key_test", {
      body: JSON.stringify({}),
      headers: {
        "content-type": "application/json",
        cookie: "better-auth.session_token=test",
      },
      method: "PATCH",
    })

    expect(response.status).toBe(400)
    expect(manager.update).not.toHaveBeenCalled()
  })
})

const apiKey = {
  configId: "org_test",
  createdAt: "2026-07-21T00:00:00.000Z",
  enabled: true,
  expiresAt: "2026-08-20T00:00:00.000Z",
  id: "key_test",
  lastRequest: null,
  metadata: { never: "returned" },
  name: "CI key",
  permissions: { organization: ["read"] },
  prefix: "org_test",
  rateLimitMax: 300,
  rateLimitTimeWindow: 60_000,
  referenceId: "org_test",
  referenceType: "organization",
  remaining: null,
  requestCount: null,
  start: null,
  updatedAt: "2026-07-21T00:00:00.000Z",
} satisfies ManagedApiKey

function createManager() {
  return {
    create: vi.fn<OrganizationApiKeyManager["create"]>(async () => ({
      ...apiKey,
      key: "org_test_secret",
    })),
    list: vi.fn<OrganizationApiKeyManager["list"]>(async () => ({
      apiKeys: [apiKey],
      limit: 50,
      offset: 0,
      total: 1,
    })),
    revoke: vi.fn<OrganizationApiKeyManager["revoke"]>(async () => ({
      ...apiKey,
      enabled: false,
    })),
    update: vi.fn<OrganizationApiKeyManager["update"]>(async (_actor, input) => ({
      ...apiKey,
      expiresAt:
        input.expiresIn !== undefined && input.expiresIn !== 0
          ? "2026-07-23T00:00:00.000Z"
          : apiKey.expiresAt,
      name: input.name ?? apiKey.name,
      permissions: input.permissions ?? apiKey.permissions,
    })),
  } satisfies OrganizationApiKeyManager
}
