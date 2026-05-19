import { describe, expect, it } from "vitest"

import { createApiApp } from "./app.js"
import { apiKeyHeaderName } from "./middleware/api-key-auth.js"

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

  it("returns API key actor context for protected identity routes", async () => {
    const app = createApiApp({
      verifyApiKey: async ({ key }) =>
        key === "valid-key"
          ? {
              actorType: "api_key",
              apiKeyId: "key_123",
              configId: "org_test",
              environment: "test",
              organizationId: "org_123",
              permissions: {
                member: ["read"],
                organization: ["read"],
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
      configId: "org_test",
      environment: "test",
      organizationId: "org_123",
      permissions: {
        member: ["read"],
        organization: ["read"],
      },
    })
    expect(response.status).toBe(200)
  })

  it("rejects missing, invalid, and under-permissioned API keys", async () => {
    const app = createApiApp({
      verifyApiKey: async ({ key }) => {
        if (key === "read-only-key") {
          return {
            actorType: "api_key",
            apiKeyId: "key_123",
            configId: "user_dev",
            environment: "dev",
            organizationId: null,
            permissions: {
              member: ["read"],
            },
          }
        }

        return null
      },
    })
    const missingResponse = await app.request("/identity/api-key/context")
    const invalidResponse = await app.request("/identity/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "invalid-key",
      },
    })
    const underPermissionedResponse = await app.request(
      "/identity/api-key/context",
      {
        headers: {
          [apiKeyHeaderName]: "read-only-key",
        },
      }
    )

    await expect(missingResponse.json()).resolves.toEqual({
      error: "Missing API key.",
    })
    expect(missingResponse.status).toBe(401)
    await expect(invalidResponse.json()).resolves.toEqual({
      error: "Invalid API key.",
    })
    expect(invalidResponse.status).toBe(401)
    await expect(underPermissionedResponse.json()).resolves.toEqual({
      error: "API key is missing required permissions.",
    })
    expect(underPermissionedResponse.status).toBe(403)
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
    expect(
      document.paths["/identity"] ?? document.paths["/identity/"]
    ).toBeDefined()
    expect(document.components.securitySchemes.ApiKeyAuth).toEqual({
      in: "header",
      name: "x-api-key",
      type: "apiKey",
    })
    expect(document.paths["/identity/api-key/context"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
  })
})
