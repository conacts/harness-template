import { afterEach, describe, expect, it } from "vitest"

import type { ApiKeyManager } from "./commands.js"
import { createProgram } from "./index.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

describe("CLI entrypoint", () => {
  afterEach(() => {
    process.exitCode = undefined
  })

  it("accepts API options before the command", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async () =>
          Response.json({
            ok: true,
            service: "api",
          }),
      },
      stdout,
    })

    await program.parseAsync(["--direct", "health"], {
      from: "user",
    })

    expect(JSON.parse(getOutput())).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/health",
    })
    expect(process.exitCode).toBe(0)
  })

  it("accepts API options after the command", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async () =>
          Response.json({
            ok: true,
            service: "api",
          }),
      },
      stdout,
    })

    await program.parseAsync(["health", "--direct"], {
      from: "user",
    })

    expect(JSON.parse(getOutput())).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/health",
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses API key creation options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        apiKeyManager: createApiKeyManager(),
        env,
      },
      stdout,
    })

    await program.parseAsync(
      [
        "api-keys",
        "create",
        "--config-id",
        "org_test",
        "--name",
        "Entrypoint test key",
        "--user-id",
        "user_123",
        "--organization-id",
        "org_123",
        "--permission",
        "organization:read",
        "--permission",
        "member:read",
        "--metadata",
        '{"purpose":"entrypoint-test"}',
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      data: {
        key: "org_test_secret",
        metadata: {
          purpose: "entrypoint-test",
        },
        permissions: {
          member: ["read"],
          organization: ["read"],
        },
      },
      ok: true,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses API key context options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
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
      },
      stdout,
    })

    await program.parseAsync(["api-keys", "context", "--key", "test-key"], {
      from: "user",
    })

    expect(JSON.parse(getOutput())).toMatchObject({
      data: {
        apiKeyId: "key_123",
      },
      ok: true,
    })
    expect(process.exitCode).toBe(0)
  })
})

function createWritableStream() {
  let output = ""

  return {
    getOutput: () => output,
    stdout: {
      write: (chunk: string) => {
        output += chunk
      },
    },
  }
}

function createApiKeyManager(): ApiKeyManager {
  const apiKey = {
    configId: "org_test",
    createdAt: "2026-05-19T00:00:00.000Z",
    enabled: true,
    expiresAt: null,
    id: "key_123",
    lastRequest: null,
    metadata: {
      purpose: "entrypoint-test",
    },
    name: "Entrypoint test key",
    permissions: {
      member: ["read"],
      organization: ["read"],
    },
    prefix: "org_test_",
    rateLimitMax: 300,
    rateLimitTimeWindow: 60_000,
    referenceId: "org_123",
    referenceType: "organization" as const,
    remaining: null,
    requestCount: 0,
    start: null,
    updatedAt: "2026-05-19T00:00:00.000Z",
  }

  return {
    createApiKey: async () => ({
      ...apiKey,
      key: "org_test_secret",
    }),
    listApiKeys: async () => ({
      apiKeys: [apiKey],
      limit: 50,
      offset: 0,
      total: 1,
    }),
    revokeApiKey: async () => ({
      ...apiKey,
      enabled: false,
    }),
  }
}
