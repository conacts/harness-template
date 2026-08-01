import { parseJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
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

  it("parses the examples cleanup receipt option before database work", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env: {
          ...env,
          DATABASE_URL: "postgres://local:test@127.0.0.1:5432/harness_cli_test",
          HARNESS_APP_URL: "https://app.example.test",
          HARNESS_DATABASE_NAME: "harness_cli_test",
          NODE_ENV: "test",
        },
      },
      stdout,
    })

    await program.parseAsync(
      ["examples", "cleanup-artifact-workflow", "--receipt-json", "not-json"],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "examples cleanup-artifact-workflow",
      error: {
        code: "EXAMPLES_CLEANUP_RECEIPT_INVALID",
      },
      ok: false,
    })
    expect(process.exitCode).toBe(1)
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
          const headers = new Headers(init?.headers)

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

  it("parses workspace create options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe("https://api.example.test/workspaces")
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            description: "Internal workspace.",
            name: "Control Plane",
            organizationId: "org_123",
            slug: "control-plane",
          })

          return Response.json(
            {
              createdAt: "2026-05-19T00:00:00.000Z",
              description: "Internal workspace.",
              id: "workspace_123",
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
        "workspaces",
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
        "Internal workspace.",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "workspaces create",
      data: {
        id: "workspace_123",
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses agent start-run options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe("https://api.example.test/agents/runs")
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toMatchObject({
            allowedToolIds: ["documents.parse"],
            objective: "Draft questionnaire answers.",
            origin: "api",
            permissions: ["documents:read"],
            policyJson: {
              mode: "read_only",
            },
            workspaceId: "workspace_123",
          })

          return Response.json(
            {
              permissionSnapshot: {
                actor: {
                  id: "key_123",
                  type: "api_key",
                },
                agentRunId: "agent_run_123",
                allowedToolIdsJson: ["documents.parse"],
                approvalPolicyJson: null,
                budgetJson: null,
                createdAt: "2026-05-21T00:00:00.000Z",
                id: "agent_perm_123",
                organizationId: "org_123",
                permissionsJson: ["documents:read"],
                workspaceId: "workspace_123",
              },
              run: {
                agentProfileId: null,
                allowedToolIdsJson: ["documents.parse"],
                budgetJson: null,
                canceledAt: null,
                chatId: null,
                chatStreamId: null,
                completedAt: null,
                correlationId: null,
                createdAt: "2026-05-21T00:00:00.000Z",
                errorCode: null,
                errorMessage: null,
                failedAt: null,
                id: "agent_run_123",
                idempotencyKey: null,
                initiatingActor: {
                  id: "key_123",
                  type: "api_key",
                },
                modelProfile: "fast",
                objective: "Draft questionnaire answers.",
                organizationId: "org_123",
                origin: "api",
                policyJson: {
                  mode: "read_only",
                },
                requestId: null,
                startedAt: "2026-05-21T00:00:00.000Z",
                status: "running",
                triggerMessageId: null,
                updatedAt: "2026-05-21T00:00:00.000Z",
                workflowRunId: null,
                workspaceId: "workspace_123",
              },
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
        "agents",
        "start-run",
        "--api-key",
        "test-key",
        "--objective",
        "Draft questionnaire answers.",
        "--origin",
        "api",
        "--workspace-id",
        "workspace_123",
        "--allowed-tool-id",
        "documents.parse",
        "--permission",
        "documents:read",
        "--policy-json",
        '{"mode":"read_only"}',
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "agents start-run",
      data: {
        run: {
          id: "agent_run_123",
        },
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses explicit false approval-required for agent tool invocations", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe(
            "https://api.example.test/agents/runs/agent_run_123/tool-invocations"
          )
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toMatchObject({
            approvalRequired: false,
            status: "completed",
            toolId: "documents.parse",
          })

          return Response.json(
            {
              agentRunId: "agent_run_123",
              aiGenerationId: null,
              approvalRequired: false,
              canceledAt: null,
              completedAt: "2026-05-21T00:00:00.000Z",
              createdAt: "2026-05-21T00:00:00.000Z",
              deniedAt: null,
              errorCode: null,
              errorMessage: null,
              failedAt: null,
              id: "agent_tool_123",
              inputHash: null,
              organizationId: "org_123",
              outputHash: null,
              redactedInputJson: null,
              redactedOutputJson: null,
              startedAt: "2026-05-21T00:00:00.000Z",
              status: "completed",
              toolCallId: null,
              toolId: "documents.parse",
              toolName: "parseDocument",
              updatedAt: "2026-05-21T00:00:00.000Z",
              workspaceId: null,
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
        "agents",
        "record-tool-invocation",
        "--api-key",
        "test-key",
        "--agent-run-id",
        "agent_run_123",
        "--tool-id",
        "documents.parse",
        "--status",
        "completed",
        "--approval-required",
        "false",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "agents record-tool-invocation",
      data: {
        approvalRequired: false,
        id: "agent_tool_123",
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses workspace update clear-description options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (_input, init) => {
          expect(init?.method).toBe("PATCH")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            description: null,
          })

          return Response.json({
            createdAt: "2026-05-19T00:00:00.000Z",
            description: null,
            id: "workspace_123",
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
        "workspaces",
        "update",
        "--api-key",
        "test-key",
        "--workspace-id",
        "workspace_123",
        "--clear-description",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "workspaces update",
      ok: true,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses document parse options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe(
            "https://api.example.test/documents/versions/docver_123/parse/text"
          )
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            contentText: "Plain text source.",
            maxChunkCharacters: 2000,
            organizationId: "org_123",
          })

          return Response.json({
            chunks: [],
            parseRun: {
              chunkCount: 0,
              completedAt: "2026-05-21T00:00:00.000Z",
              createdAt: "2026-05-21T00:00:00.000Z",
              documentId: "doc_123",
              documentVersionId: "docver_123",
              errorMessage: null,
              failedAt: null,
              id: "docparse_123",
              organizationId: "org_123",
              parserType: "plain_text",
              startedAt: "2026-05-21T00:00:00.000Z",
              status: "completed",
              updatedAt: "2026-05-21T00:00:00.000Z",
            },
            sourceSpans: [],
          })
        },
      },
      stdout,
    })

    await program.parseAsync(
      [
        "documents",
        "parse-text-version",
        "--api-key",
        "test-key",
        "--document-version-id",
        "docver_123",
        "--organization-id",
        "org_123",
        "--content-text",
        "Plain text source.",
        "--max-chunk-characters",
        "2000",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "documents parse-text-version",
      data: {
        parseRun: {
          id: "docparse_123",
        },
      },
      ok: true,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses connector sync options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe(
            "https://api.example.test/connectors/connections/conn_123/sync"
          )
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            mode: "incremental",
            organizationId: "org_123",
          })

          return Response.json(
            {
              artifactCount: 0,
              canceledAt: null,
              completedAt: "2026-05-26T00:00:00.000Z",
              connectionId: "conn_123",
              createdAt: "2026-05-26T00:00:00.000Z",
              cursorKey: "mock_fixture_cursor",
              errorCode: null,
              errorMessage: null,
              failedAt: null,
              id: "connsync_123",
              metadata: null,
              mode: "incremental",
              organizationId: "org_123",
              providerId: "mock",
              resourceCount: 2,
              startedAt: "2026-05-26T00:00:00.000Z",
              status: "completed",
              updatedAt: "2026-05-26T00:00:00.000Z",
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
        "connectors",
        "sync",
        "start",
        "--api-key",
        "test-key",
        "--connection-id",
        "conn_123",
        "--organization-id",
        "org_123",
        "--mode",
        "incremental",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "connectors sync start",
      data: {
        id: "connsync_123",
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses evidence citation options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe(
            "https://api.example.test/evidence/claims/eclaim_123/citations"
          )
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            organizationId: "org_123",
            quoteHash: "sha256:quote",
            quoteText: "Customer data is encrypted at rest.",
            relation: "supports",
            source: {
              documentChunkId: "docchunk_123",
              documentId: "doc_123",
              documentSourceSpanId: "docspan_123",
              documentVersionId: "docver_123",
            },
          })

          return Response.json(
            {
              aiGenerationId: null,
              createdAt: "2026-05-21T00:00:00.000Z",
              evidenceClaimId: "eclaim_123",
              id: "ecite_123",
              organizationId: "org_123",
              quoteHash: null,
              quoteText: "Customer data is encrypted at rest.",
              relation: "supports",
              source: {
                documentChunkId: "docchunk_123",
                documentId: "doc_123",
                documentSourceSpanId: "docspan_123",
                documentVersionId: "docver_123",
              },
              workspaceId: null,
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
        "evidence",
        "attach-citation",
        "--api-key",
        "test-key",
        "--evidence-claim-id",
        "eclaim_123",
        "--organization-id",
        "org_123",
        "--document-id",
        "doc_123",
        "--document-version-id",
        "docver_123",
        "--document-chunk-id",
        "docchunk_123",
        "--document-source-span-id",
        "docspan_123",
        "--relation",
        "supports",
        "--quote-text",
        "Customer data is encrypted at rest.",
        "--quote-hash",
        "sha256:quote",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "evidence attach-citation",
      data: {
        id: "ecite_123",
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses export create options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe("https://api.example.test/exports")
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            fileName: "evidence-packet.md",
            format: "markdown",
            input: {
              body: "## Summary\n\nThe control is supported.",
              title: "Evidence Packet",
            },
            metadataJson: {
              purpose: "entrypoint-test",
            },
            organizationId: "org_123",
            sourceResource: {
              id: "eclaim_123",
              type: "evidence_claim",
            },
            title: "Evidence Packet",
            workspaceId: "workspace_123",
          })

          return Response.json(
            {
              byteSize: 26,
              checksumSha256: "sha256:export",
              completedAt: "2026-05-23T00:00:00.000Z",
              createdAt: "2026-05-23T00:00:00.000Z",
              createdByUserId: null,
              errorCode: null,
              errorMessage: null,
              failedAt: null,
              fileName: "evidence-packet.md",
              format: "markdown",
              id: "export_123",
              metadataJson: {
                purpose: "entrypoint-test",
              },
              mimeType: "text/markdown",
              organizationId: "org_123",
              sourceResource: {
                id: "eclaim_123",
                type: "evidence_claim",
              },
              status: "completed",
              storageObjectId: "obj_123",
              title: "Evidence Packet",
              updatedAt: "2026-05-23T00:00:00.000Z",
              workspaceId: "workspace_123",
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
        "exports",
        "create",
        "--api-key",
        "test-key",
        "--organization-id",
        "org_123",
        "--workspace-id",
        "workspace_123",
        "--source-resource-type",
        "evidence_claim",
        "--source-resource-id",
        "eclaim_123",
        "--title",
        "Evidence Packet",
        "--file-name",
        "evidence-packet.md",
        "--metadata-json",
        '{"purpose":"entrypoint-test"}',
        "--format",
        "markdown",
        "--markdown-title",
        "Evidence Packet",
        "--body",
        "## Summary\n\nThe control is supported.",
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "exports create",
      data: {
        id: "export_123",
      },
      ok: true,
      status: 201,
    })
    expect(process.exitCode).toBe(0)
  })

  it("parses chat message options", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers)

          expect(readFetchInputUrl(input)).toBe("https://api.example.test/chats/chat_123/messages")
          expect(headers.get("x-api-key")).toBe("test-key")
          expect(init?.method).toBe("POST")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            metadata: {
              channel: "entrypoint-test",
            },
            parts: [
              {
                text: "Summarize this.",
                type: "text",
              },
            ],
            role: "user",
            source: "human",
            workspaceId: "workspace_123",
          })

          return Response.json(
            {
              agentRunId: null,
              aiGenerationId: null,
              chatId: "chat_123",
              createdAt: "2026-05-21T00:00:00.000Z",
              createdByActor: {
                id: "key_123",
                type: "api_key",
              },
              id: "chatmsg_123",
              metadata: {
                channel: "entrypoint-test",
              },
              organizationId: "org_123",
              parts: [
                {
                  text: "Summarize this.",
                  type: "text",
                },
              ],
              role: "user",
              source: "human",
              workspaceId: "workspace_123",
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
        "chats",
        "post-message",
        "--api-key",
        "test-key",
        "--chat-id",
        "chat_123",
        "--role",
        "user",
        "--source",
        "human",
        "--workspace-id",
        "workspace_123",
        "--metadata-json",
        '{"channel":"entrypoint-test"}',
        "--parts-json",
        '[{"type":"text","text":"Summarize this."}]',
      ],
      {
        from: "user",
      }
    )

    expect(JSON.parse(getOutput())).toMatchObject({
      command: "chats post-message",
      data: {
        id: "chatmsg_123",
      },
      ok: true,
      status: 201,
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
