import { afterEach, describe, expect, it } from "vitest"

import { createProgram } from "./index.js"
import { createApiKeyManagerFixture } from "./testing/api-key-manager.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

describe("CLI entrypoint", () => {
  afterEach(() => {
    process.exitCode = undefined
  })

  it("prints help without treating an empty command as a failure", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      stdout,
    })

    await program.parseAsync([], {
      from: "user",
    })

    expect(getOutput()).toContain("Usage: harness-cli")
    expect(process.exitCode).toBe(0)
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
        apiKeyManager: createApiKeyManagerFixture({
          metadata: {
            purpose: "entrypoint-test",
          },
          name: "Entrypoint test key",
          permissions: {
            member: ["read"],
            organization: ["read"],
          },
        }),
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

  it("parses project create options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = init?.headers as Headers

          expect(input.toString()).toBe("https://api.example.test/projects")
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(JSON.parse(init?.body?.toString() ?? "{}")).toEqual({
            description: "Internal project.",
            name: "Control Plane",
            organizationId: "org_123",
            slug: "control-plane",
          })

          return Response.json(
            {
              createdAt: "2026-05-19T00:00:00.000Z",
              description: "Internal project.",
              id: "project_123",
              name: "Control Plane",
              organizationId: "org_123",
              slug: "control-plane",
              updatedAt: "2026-05-19T00:00:00.000Z",
            },
            {
              status: 201,
            }
          )
        },
      },
      stdout,
    })

    await program.parseAsync(
      [
        "projects",
        "create",
        "--api-key",
        "test-key",
        "--organization-id",
        "org_123",
        "--name",
        "Control Plane",
        "--slug",
        "control-plane",
        "--description",
        "Internal project.",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "projects create",
      data: {
        id: "project_123",
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses project update clear-description options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (_input, init) => {
          expect(init?.method).toBe("PATCH")
          expect(JSON.parse(init?.body?.toString() ?? "{}")).toEqual({
            description: null,
          })

          return Response.json({
            createdAt: "2026-05-19T00:00:00.000Z",
            description: null,
            id: "project_123",
            name: "Control Plane",
            organizationId: "org_123",
            slug: "control-plane",
            updatedAt: "2026-05-19T00:00:00.000Z",
          })
        },
      },
      stdout,
    })

    await program.parseAsync(
      [
        "projects",
        "update",
        "--api-key",
        "test-key",
        "--project-id",
        "project_123",
        "--clear-description",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "projects update",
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
