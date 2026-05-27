import { describe, expect, it } from "vitest"

import {
  runApiKeyContext,
  runApiKeyCreate,
  runApiKeyList,
  runApiKeyRevoke,
  runHealth,
  runWorkspaceCreate,
  runWorkspaceDelete,
  runWorkspaceGet,
  runWorkspaceList,
  runWorkspaceUpdate,
  runReady,
} from "./commands.js"
import { createApiKeyManagerFixture } from "./testing/api-key-manager.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const workspaceResponse = {
  createdAt: "2026-05-19T00:00:00.000Z",
  description: null,
  id: "workspace_123",
  name: "Control Plane",
  organizationId: "org_123",
  slug: "control-plane",
  updatedAt: "2026-05-19T00:00:00.000Z",
}

describe("CLI command handlers", () => {
  it("uses the portless API URL by default", async () => {
    const result = await runHealth({
      env,
      fetch: async () =>
        Response.json({
          ok: true,
          service: "api",
        }),
    })

    expect(result).toMatchObject({
      ok: true,
      target: "https://api.example.test/health",
    })
  })

  it("can target the direct API URL", async () => {
    const result = await runReady({
      direct: true,
      env,
      fetch: async () =>
        Response.json({
          database: {
            ok: true,
          },
          ok: true,
        }),
    })

    expect(result).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/ready",
    })
  })

  it("creates API keys through the injected auth manager", async () => {
    const result = await runApiKeyCreate({
      apiKeyManager: createApiKeyManagerFixture(),
      configId: "org_test",
      name: "CLI test key",
      organizationId: "org_123",
      permissions: {
        organization: ["read"],
      },
      userId: "user_123",
    })

    expect(result).toMatchObject({
      data: {
        configId: "org_test",
        key: "org_test_secret",
        name: "CLI test key",
        permissions: {
          organization: ["read"],
        },
        referenceId: "org_123",
      },
      ok: true,
    })
  })

  it("preserves structured error codes from the injected auth manager", async () => {
    const apiKeyManager = createApiKeyManagerFixture()
    const error = Object.assign(new Error("Unknown API key config id: unknown."), {
      code: "AUTH_API_KEY_CONFIG_UNKNOWN",
    })
    const result = await runApiKeyCreate({
      apiKeyManager: {
        ...apiKeyManager,
        createApiKey: async () => {
          throw error
        },
      },
      configId: "unknown",
      name: "Invalid key",
      userId: "user_123",
    })

    expect(result).toMatchObject({
      error: {
        code: "AUTH_API_KEY_CONFIG_UNKNOWN",
        message: "Unknown API key config id: unknown.",
      },
      ok: false,
    })
  })

  it("lists API keys through the injected auth manager", async () => {
    const result = await runApiKeyList({
      apiKeyManager: createApiKeyManagerFixture(),
      configId: "org_test",
      organizationId: "org_123",
    })

    expect(result).toMatchObject({
      data: {
        apiKeys: [
          {
            id: "key_123",
            referenceId: "org_123",
          },
        ],
        total: 1,
      },
      ok: true,
    })
  })

  it("revokes API keys through the injected auth manager", async () => {
    const result = await runApiKeyRevoke({
      apiKeyManager: createApiKeyManagerFixture(),
      configId: "org_test",
      keyId: "key_123",
      userId: "user_123",
    })

    expect(result).toMatchObject({
      data: {
        enabled: false,
        id: "key_123",
      },
      ok: true,
    })
  })

  it("resolves API key context through the running API", async () => {
    const result = await runApiKeyContext({
      env,
      fetch: async (_input, init) => {
        const headers = init?.headers as Headers

        expect(headers.get("x-api-key")).toBe("test-key")

        return Response.json({
          actorType: "api_key",
          apiKeyId: "key_123",
          configId: "org_test",
          environment: "test",
          organizationId: "org_123",
          permissions: {
            organization: ["read"],
          },
        })
      },
      key: "test-key",
    })

    expect(result).toMatchObject({
      data: {
        apiKeyId: "key_123",
      },
      ok: true,
      target: "https://api.example.test/identity/api-key/context",
    })
  })

  it("preserves structured API error codes from HTTP responses", async () => {
    const result = await runApiKeyContext({
      env,
      fetch: async () =>
        Response.json(
          {
            code: "API_KEY_INVALID",
            error: "Invalid API key.",
          },
          {
            status: 401,
          }
        ),
      key: "invalid-key",
    })

    expect(result).toMatchObject({
      error: {
        body: {
          code: "API_KEY_INVALID",
          error: "Invalid API key.",
        },
        code: "API_KEY_INVALID",
        message: "Invalid API key.",
      },
      ok: false,
      status: 401,
      target: "https://api.example.test/identity/api-key/context",
    })
  })

  it("lists workspaces through the running API", async () => {
    const result = await runWorkspaceList({
      apiKey: "test-key",
      env,
      fetch: async (input, init) => {
        const headers = init?.headers as Headers

        expect(input.toString()).toBe("https://api.example.test/workspaces?organizationId=org_123")
        expect(headers.get("x-api-key")).toBe("test-key")

        return Response.json({
          workspaces: [workspaceResponse],
          total: 1,
        })
      },
      organizationId: "org_123",
    })

    expect(result).toMatchObject({
      command: "workspaces list",
      data: {
        total: 1,
      },
      ok: true,
    })
  })

  it("returns JSON failures for workspace API client configuration errors", async () => {
    const result = await runWorkspaceList({
      env: {},
      fetch: async () => {
        throw new Error("fetch should not run")
      },
    })

    expect(result).toMatchObject({
      command: "workspaces list",
      error: {
        message: expect.stringContaining("Invalid CLI environment."),
      },
      ok: false,
    })
  })

  it("preserves operation client error messages without API error bodies", async () => {
    const result = await runWorkspaceList({
      env,
      fetch: async () =>
        new Response("{", {
          headers: {
            "content-type": "application/json",
          },
          status: 200,
        }),
    })

    expect(result).toMatchObject({
      command: "workspaces list",
      error: {
        message: "Invalid JSON response.",
      },
      ok: false,
      status: 200,
      target: "https://api.example.test/workspaces",
    })
  })

  it("creates, updates, and deletes workspaces through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: init?.body ? JSON.parse(init.body.toString()) : undefined,
        method: init?.method,
        target: input.toString(),
      })

      return Response.json(
        init?.method === "DELETE"
          ? {
              deleted: true,
              workspaceId: "workspace_123",
            }
          : workspaceResponse,
        {
          status: init?.method === "POST" ? 201 : 200,
        }
      )
    }

    await expect(
      runWorkspaceCreate({
        apiKey: "test-key",
        description: "Internal workspace.",
        env,
        fetch,
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
    ).resolves.toMatchObject({
      ok: true,
      status: 201,
    })
    await expect(
      runWorkspaceUpdate({
        apiKey: "test-key",
        description: "Updated workspace.",
        env,
        fetch,
        name: "Updated Workspace",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      ok: true,
      status: 200,
    })
    await expect(
      runWorkspaceDelete({
        apiKey: "test-key",
        env,
        fetch,
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      data: {
        deleted: true,
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          description: "Internal workspace.",
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        },
        method: "POST",
        target: "https://api.example.test/workspaces",
      },
      {
        body: {
          description: "Updated workspace.",
          name: "Updated Workspace",
        },
        method: "PATCH",
        target: "https://api.example.test/workspaces/workspace_123",
      },
      {
        body: undefined,
        method: "DELETE",
        target: "https://api.example.test/workspaces/workspace_123",
      },
    ])
  })

  it("gets workspaces and validates workspace update inputs", async () => {
    await expect(
      runWorkspaceGet({
        apiKey: "test-key",
        env,
        fetch: async () => Response.json(workspaceResponse),
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "workspaces get",
      ok: true,
      target: "https://api.example.test/workspaces/workspace_123",
    })

    await expect(
      runWorkspaceUpdate({
        apiKey: "test-key",
        env,
        fetch: async () => Response.json(workspaceResponse),
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass at least one workspace field to update.",
      },
      ok: false,
    })

    await expect(
      runWorkspaceUpdate({
        apiKey: "test-key",
        clearDescription: true,
        description: "Updated workspace.",
        env,
        fetch: async () => Response.json(workspaceResponse),
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass either --description or --clear-description, not both.",
      },
      ok: false,
    })
  })
})
