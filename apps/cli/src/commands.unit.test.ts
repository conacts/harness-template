import crypto from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { createResolvedExample, type ResolvedExample } from "@repo/examples"
import { parseOptionalJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  runApiKeyContext,
  runApiKeyCreate,
  runApiKeyList,
  runApiKeyRevoke,
  runExamplesCleanupArtifactWorkflow,
  runExamplesCleanupReferenceOrganization,
  runHealth,
  runExamplesMaterializeArtifactWorkflow,
  runExamplesMaterializeReferenceOrganization,
  runWorkspaceCreate,
  runWorkspaceDelete,
  runWorkspaceGet,
  runWorkspaceList,
  runWorkspaceUpdate,
  runReady,
} from "./commands.js"
import { createApiKeyManagerFixture } from "./testing/api-key-manager.js"

const env = {
  DATABASE_URL: "postgres://local:test@127.0.0.1:5432/harness_cli_test",
  HARNESS_APP_URL: "https://app.example.test",
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_DATABASE_NAME: "harness_cli_test",
  HARNESS_WORKSPACE: "test-workspace",
  NODE_ENV: "test",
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

  it("materializes artifact workflows without an app URL or valid reference password", async () => {
    const sourceResolvedExample = buildResolvedExample("resolved_source")
    const materializedResolvedExample = buildResolvedExample("resolved_materialized")
    let receivedSourceResolvedExample: ResolvedExample | null = null
    let receivedTargetSafety: string | null = null
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesMaterializeArtifactWorkflow({
        env: {
          ...env,
          HARNESS_APP_URL: undefined,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "x".repeat(129),
        },
        examplesLocalAdapter: {
          createSourceExampleEffect: () =>
            Effect.succeed({
              resolvedExample: sourceResolvedExample,
            }),
          loadDbClientEffect: () => Effect.succeed({}),
          materializeEffect: (input) => {
            receivedSourceResolvedExample = input.sourceResolvedExample
            receivedTargetSafety = input.target.safety

            return Effect.succeed({ resolvedExample: materializedResolvedExample })
          },
        },
        runId: "run-test-123",
      })
    )

    expect(receivedSourceResolvedExample).toBe(sourceResolvedExample)
    expect(receivedTargetSafety).toBe("local-development-only")
    expect(result).toMatchObject({
      command: "examples materialize-artifact-workflow",
      data: {
        example: {
          materializedResolvedExampleId: "resolved_materialized",
          sourceResolvedExampleId: "resolved_source",
        },
        cleanup: {
          cleanupHints: [
            {
              resourceKey: "organization:org_123",
            },
            {
              resourceKey: "workspace:workspace_123",
            },
          ],
          resources: [
            {
              resourceKey: "organization:org_123",
            },
            {
              resourceKey: "workspace:workspace_123",
            },
          ],
        },
        runId: "run-test-123",
      },
      ok: true,
    })
  })

  it("rejects inherited sibling targets before artifact workflow commands load the database", async () => {
    const siblingDatabaseUrl = new URL(env.DATABASE_URL)
    siblingDatabaseUrl.pathname = "/harness_sibling_test"
    let databaseLoads = 0
    const siblingEnv = {
      ...env,
      DATABASE_URL: siblingDatabaseUrl.toString(),
      HARNESS_DATABASE_NAME: "harness_sibling_test",
    }
    const loadDbClientEffect = () =>
      Effect.sync(() => {
        databaseLoads += 1
        return {}
      })
    const [materializeResult, cleanupResult] = await withCurrentWorktreeDatabaseTarget(
      env.DATABASE_URL,
      () =>
        Promise.all([
          runExamplesMaterializeArtifactWorkflow({
            env: siblingEnv,
            examplesLocalAdapter: {
              createSourceExampleEffect: () =>
                Effect.succeed({ resolvedExample: buildResolvedExample("resolved_source") }),
              loadDbClientEffect,
              materializeEffect: () =>
                Effect.succeed({ resolvedExample: buildResolvedExample("resolved_materialized") }),
            },
            runId: "run-test-123",
          }),
          runExamplesCleanupArtifactWorkflow({
            env: siblingEnv,
            examplesLocalAdapter: {
              cleanupEffect: (input) =>
                Effect.succeed({
                  counts: {
                    deleted: 0,
                    failed: 0,
                    skipped: input.projection.resources.length,
                  },
                  deleted: [],
                  failed: [],
                  runId: input.runId,
                  skipped: input.projection.resources.map((resource) => ({
                    code: null,
                    message: null,
                    ownerPackage: resource.ownerPackage,
                    resourceId: resource.resourceId,
                    resourceKey: resource.resourceKey,
                    resourceType: resource.resourceType,
                    status: "skipped" as const,
                  })),
                }),
              loadDbClientEffect,
            },
            receiptJson: JSON.stringify(buildCleanupReceipt()),
          }),
        ])
    )

    expect(databaseLoads).toBe(0)
    for (const result of [materializeResult, cleanupResult]) {
      expect(result).toMatchObject({
        error: {
          code: "EXAMPLES_MATERIALIZER_TARGET_NOT_CURRENT_WORKTREE",
          message:
            "Example writes require the harness-selected current-worktree database. Run `pnpm runtime:setup` and `pnpm db:setup`.",
        },
        ok: false,
      })
    }
  })

  it("requires explicit local-password opt-in before loading reference materialization", async () => {
    let databaseLoads = 0
    const result = await runExamplesMaterializeReferenceOrganization({
      env: {
        ...env,
        HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
      },
      examplesLocalAdapter: {
        loadDbClientEffect: () =>
          Effect.sync(() => {
            databaseLoads += 1
            return {}
          }),
      },
      runId: "reference-test",
    })

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: { code: "EXAMPLES_REFERENCE_PASSWORD_OPT_IN_REQUIRED" },
      ok: false,
    })
  })

  it("rejects invalid reference passwords before loading reference materialization", async () => {
    let databaseLoads = 0
    const result = await runExamplesMaterializeReferenceOrganization({
      allowLocalPassword: true,
      env: {
        ...env,
        HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "x".repeat(129),
      },
      examplesLocalAdapter: {
        loadDbClientEffect: () =>
          Effect.sync(() => {
            databaseLoads += 1
            return {}
          }),
      },
      runId: "reference-test",
    })

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
      },
      ok: false,
    })
    if (result.ok) {
      throw new Error("Expected reference materialization to reject an invalid password.")
    }
    expect(result.error.message).toContain("HARNESS_REFERENCE_ORGANIZATION_PASSWORD")
  })

  it("rejects reference run ids beyond the identity scope before loading the database", async () => {
    let databaseLoads = 0
    const materializeResult = await runExamplesMaterializeReferenceOrganization({
      allowLocalPassword: true,
      env: {
        ...env,
        HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
      },
      examplesLocalAdapter: {
        loadDbClientEffect: () =>
          Effect.sync(() => {
            databaseLoads += 1
            return {}
          }),
      },
      runId: "a".repeat(33),
    })
    const cleanupResult = await runExamplesCleanupReferenceOrganization({
      env,
      examplesLocalAdapter: {
        loadDbClientEffect: () =>
          Effect.sync(() => {
            databaseLoads += 1
            return {}
          }),
      },
      receiptJson: JSON.stringify({
        ...buildCleanupReceipt(),
        runId: "a".repeat(33),
      }),
    })

    expect(databaseLoads).toBe(0)
    for (const result of [materializeResult, cleanupResult]) {
      expect(result).toMatchObject({
        error: {
          code: "EXAMPLES_MATERIALIZER_RUN_ID_INVALID",
          message:
            "Expected --run-id to contain 3-32 lowercase letters or numbers separated by single dashes, starting and ending with a letter or number.",
        },
        ok: false,
      })
    }
  })

  it.each(["demo-", "demo--1"])(
    "rejects reference run id %s before loading the database",
    async (runId) => {
      let databaseLoads = 0
      const result = await runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        runId,
      })

      expect(databaseLoads).toBe(0)
      expect(result).toMatchObject({
        error: {
          code: "EXAMPLES_MATERIALIZER_RUN_ID_INVALID",
          message:
            "Expected --run-id to contain 3-32 lowercase letters or numbers separated by single dashes, starting and ending with a letter or number.",
        },
        ok: false,
      })
    }
  )

  it("emits a bounded secret-free reference organization receipt", async () => {
    const password = "not-returned-password"
    let receivedPassword: string | null = null
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: password,
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () => Effect.succeed({}),
          materializeEffect: (input) => {
            receivedPassword = input.password

            return Effect.succeed({
              actors: {
                admin: "reference-admin-reference-test@example.test",
                member: "reference-member-reference-test@example.test",
                outsider: "reference-outsider-reference-test@example.test",
                owner: "reference-owner-reference-test@example.test",
              },
              organizationId: input.sourceResolvedExample.graph.organizationId,
              resolvedExample: input.sourceResolvedExample,
              workspaceId: input.sourceResolvedExample.graph.workspaceId,
            })
          },
        },
        runId: "reference-test",
      })
    )

    expect(receivedPassword).toBe(password)
    expect(result).toMatchObject({
      command: "examples materialize-reference-organization",
      data: {
        contractVersion: 1,
        runId: "reference-test",
        signInUrl: "https://app.example.test/sign-in",
      },
      ok: true,
    })
    expect(JSON.stringify(result)).not.toContain(password)
    expect(JSON.stringify(result)).not.toMatch(/hash|session|token/i)
  })

  it("creates distinct default reference run ids within the same second", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-08-04T19:38:24.000Z"))
    const randomUuid = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000000")
      .mockReturnValueOnce("11111111-1111-4111-8111-111111111111")
    const receivedRunIds: string[] = []

    try {
      const results = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, async () =>
        Promise.all(
          [undefined, undefined].map(() =>
            runExamplesMaterializeReferenceOrganization({
              allowLocalPassword: true,
              env: {
                ...env,
                HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
              },
              examplesLocalAdapter: {
                loadDbClientEffect: () => Effect.succeed({}),
                materializeEffect: (input) => {
                  receivedRunIds.push(input.runId)

                  return Effect.succeed({
                    actors: {
                      admin: `reference-admin-${input.runId}@example.test`,
                      member: `reference-member-${input.runId}@example.test`,
                      outsider: `reference-outsider-${input.runId}@example.test`,
                      owner: `reference-owner-${input.runId}@example.test`,
                    },
                    organizationId: input.sourceResolvedExample.graph.organizationId,
                    resolvedExample: input.sourceResolvedExample,
                    workspaceId: input.sourceResolvedExample.graph.workspaceId,
                  })
                },
              },
            })
          )
        )
      )

      expect(results.every((result) => result.ok)).toBe(true)
      expect(receivedRunIds).toEqual(["run-20260804193824-00000000", "run-20260804193824-11111111"])
    } finally {
      randomUuid.mockRestore()
      vi.useRealTimers()
    }
  })

  it("requires a valid app URL only for reference organization materialization", async () => {
    let databaseLoads = 0
    const result = await runExamplesMaterializeReferenceOrganization({
      allowLocalPassword: true,
      env: {
        ...env,
        HARNESS_APP_URL: undefined,
        HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
      },
      examplesLocalAdapter: {
        loadDbClientEffect: () =>
          Effect.sync(() => {
            databaseLoads += 1
            return {}
          }),
      },
      runId: "reference-test",
    })

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
      },
      ok: false,
    })
    if (result.ok) {
      throw new Error("Expected missing HARNESS_APP_URL to fail reference materialization.")
    }
    expect(result.error.message).toContain("HARNESS_APP_URL")
  })

  it.each(["mailto:user@example.test", "file:///tmp/reference-organization"])(
    "rejects non-HTTP app URL %s before loading the database",
    async (appUrl) => {
      let databaseLoads = 0
      const result = await runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_APP_URL: appUrl,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        runId: "reference-test",
      })

      expect(databaseLoads).toBe(0)
      expect(result).toMatchObject({
        error: {
          code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
        },
        ok: false,
      })
      if (result.ok) {
        throw new Error("Expected a non-HTTP HARNESS_APP_URL to fail reference materialization.")
      }
      expect(result.error.message).toContain("HARNESS_APP_URL")
    }
  )

  it.each(["https://operator@app.example.test", "https://operator:topsecret@app.example.test"])(
    "rejects app URL credentials before loading the database",
    async (appUrl) => {
      let databaseLoads = 0
      const result = await runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_APP_URL: appUrl,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        runId: "reference-test",
      })

      expect(databaseLoads).toBe(0)
      expect(result).toMatchObject({
        error: {
          code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
        },
        ok: false,
      })
      expect(JSON.stringify(result)).not.toMatch(/operator|topsecret/)
    }
  )

  it("rejects an oversized reference sign-in URL before materializing durable state", async () => {
    let databaseLoads = 0
    let materializations = 0
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_APP_URL: `https://${"a".repeat(50_000)}.example.test`,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
          materializeEffect: (input) => {
            materializations += 1
            return Effect.succeed({
              actors: {
                admin: "reference-admin-reference-test@example.test",
                member: "reference-member-reference-test@example.test",
                outsider: "reference-outsider-reference-test@example.test",
                owner: "reference-owner-reference-test@example.test",
              },
              organizationId: input.sourceResolvedExample.graph.organizationId,
              resolvedExample: input.sourceResolvedExample,
              workspaceId: input.sourceResolvedExample.graph.workspaceId,
            })
          },
        },
        runId: "reference-test",
      })
    )

    expect(databaseLoads).toBe(0)
    expect(materializations).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_RECEIPT_TOO_LARGE",
      },
      ok: false,
    })
  })

  it("rejects inherited sibling targets before reference organization materialization loads the database", async () => {
    let databaseLoads = 0
    const siblingDatabaseUrl = new URL(env.DATABASE_URL)
    siblingDatabaseUrl.pathname = "/harness_sibling_test"
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          DATABASE_URL: siblingDatabaseUrl.toString(),
          HARNESS_DATABASE_NAME: "harness_sibling_test",
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        runId: "reference-test",
      })
    )

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_TARGET_NOT_CURRENT_WORKTREE",
        message:
          "Example writes require the harness-selected current-worktree database. Run `pnpm runtime:setup` and `pnpm db:setup`.",
      },
      ok: false,
    })
  })

  it("rejects an inherited sibling workspace before reference organization materialization loads the database", async () => {
    let databaseLoads = 0
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
          HARNESS_WORKSPACE: "sibling-workspace",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        runId: "reference-test",
      })
    )

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_TARGET_NOT_CURRENT_WORKTREE",
        message:
          "Example writes require the harness-selected current-worktree database. Run `pnpm runtime:setup` and `pnpm db:setup`.",
      },
      ok: false,
    })
  })

  it("rejects an inherited sibling app URL before reference organization materialization loads the database", async () => {
    let databaseLoads = 0
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesMaterializeReferenceOrganization({
        allowLocalPassword: true,
        env: {
          ...env,
          HARNESS_APP_URL: "https://app.sibling-worktree.localhost",
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "not-returned-password",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        runId: "reference-test",
      })
    )

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_TARGET_NOT_CURRENT_WORKTREE",
        message:
          "Example writes require the harness-selected current-worktree database. Run `pnpm runtime:setup` and `pnpm db:setup`.",
      },
      ok: false,
    })
  })

  it("cleans artifact workflows without an app URL or valid reference password", async () => {
    const receipt = buildCleanupReceipt()
    let receivedRunId: string | null = null
    let receivedResourceKeys: readonly string[] = []
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesCleanupArtifactWorkflow({
        env: {
          ...env,
          HARNESS_APP_URL: undefined,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "x".repeat(129),
        },
        examplesLocalAdapter: {
          cleanupEffect: (input) => {
            receivedRunId = input.runId
            receivedResourceKeys = input.projection.resources.map(
              (resource) => resource.resourceKey
            )

            return Effect.succeed({
              counts: { deleted: 4, failed: 0, skipped: 0 },
              deleted: input.projection.resources.map((resource) => ({
                code: null,
                message: null,
                ownerPackage: resource.ownerPackage,
                resourceId: resource.resourceId,
                resourceKey: resource.resourceKey,
                resourceType: resource.resourceType,
                status: "deleted",
              })),
              failed: [],
              runId: input.runId,
              skipped: [],
            })
          },
          loadDbClientEffect: () => Effect.succeed({}),
        },
        receiptJson: JSON.stringify(receipt),
      })
    )

    expect(receivedRunId).toBe("run-test-123")
    expect(receivedResourceKeys).toEqual([
      "member:member_examples_int_run-test-123",
      "organization:org_examples_int_run-test-123",
      "user:user_examples_int_run-test-123",
      "workspace:workspace_123",
    ])
    expect(result).toMatchObject({
      command: "examples cleanup-artifact-workflow",
      data: {
        counts: { deleted: 4, failed: 0, skipped: 0 },
        runId: "run-test-123",
      },
      ok: true,
    })
  })

  it("routes reference cleanup without an app URL or valid reference password", async () => {
    const receipt = buildCleanupReceipt()
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesCleanupReferenceOrganization({
        env: {
          ...env,
          HARNESS_APP_URL: undefined,
          HARNESS_REFERENCE_ORGANIZATION_PASSWORD: "x".repeat(129),
        },
        examplesLocalAdapter: {
          cleanupEffect: (input) =>
            Effect.succeed({
              counts: { deleted: input.projection.resources.length, failed: 0, skipped: 0 },
              deleted: input.projection.resources.map((resource) => ({
                code: null,
                message: null,
                ownerPackage: resource.ownerPackage,
                resourceId: resource.resourceId,
                resourceKey: resource.resourceKey,
                resourceType: resource.resourceType,
                status: "deleted",
              })),
              failed: [],
              runId: input.runId,
              skipped: [],
            }),
          loadDbClientEffect: () => Effect.succeed({}),
        },
        receiptJson: JSON.stringify(receipt),
      })
    )

    expect(result).toMatchObject({
      command: "examples cleanup-reference-organization",
      data: { runId: "run-test-123" },
      ok: true,
    })
  })

  it("rejects a reference cleanup receipt from a sibling workspace before loading the database", async () => {
    let cleanupCalls = 0
    let databaseLoads = 0
    const receipt = buildCleanupReceipt()
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesCleanupReferenceOrganization({
        env,
        examplesLocalAdapter: {
          cleanupEffect: () => {
            cleanupCalls += 1
            return Effect.die("cleanup must not run")
          },
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        receiptJson: JSON.stringify({
          ...receipt,
          environment: {
            ...receipt.environment,
            harnessWorkspace: "sibling-workspace",
          },
        }),
      })
    )

    expect(cleanupCalls).toBe(0)
    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_CLEANUP_RECEIPT_WORKSPACE_MISMATCH",
        message:
          "Reference organization cleanup requires a receipt emitted for the current harness workspace.",
      },
      ok: false,
    })
  })

  it("rejects inherited sibling targets before reference organization cleanup loads the database", async () => {
    let databaseLoads = 0
    const siblingDatabaseUrl = new URL(env.DATABASE_URL)
    siblingDatabaseUrl.pathname = "/harness_sibling_test"
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesCleanupReferenceOrganization({
        env: {
          ...env,
          DATABASE_URL: siblingDatabaseUrl.toString(),
          HARNESS_DATABASE_NAME: "harness_sibling_test",
        },
        examplesLocalAdapter: {
          loadDbClientEffect: () =>
            Effect.sync(() => {
              databaseLoads += 1
              return {}
            }),
        },
        receiptJson: JSON.stringify(buildCleanupReceipt()),
      })
    )

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_TARGET_NOT_CURRENT_WORKTREE",
        message:
          "Example writes require the harness-selected current-worktree database. Run `pnpm runtime:setup` and `pnpm db:setup`.",
      },
      ok: false,
    })
  })

  it("returns a failed command with the partial cleanup summary", async () => {
    const receipt = buildCleanupReceipt()
    const failedResource = receipt.cleanup.resources[0]
    const result = await withCurrentWorktreeDatabaseTarget(env.DATABASE_URL, () =>
      runExamplesCleanupArtifactWorkflow({
        env,
        examplesLocalAdapter: {
          cleanupEffect: (input) =>
            Effect.succeed({
              counts: { deleted: 0, failed: 1, skipped: 3 },
              deleted: [],
              failed: failedResource
                ? [
                    {
                      code: "EXAMPLES_CLEANUP_RESOURCE_DELETE_FAILED",
                      message: "Failed to delete a materialized example resource.",
                      ownerPackage: failedResource.ownerPackage,
                      resourceId: failedResource.resourceId,
                      resourceKey: failedResource.resourceKey,
                      resourceType: failedResource.resourceType,
                      status: "failed",
                    },
                  ]
                : [],
              runId: input.runId,
              skipped: input.projection.resources.slice(1).map((resource) => ({
                code: null,
                message: null,
                ownerPackage: resource.ownerPackage,
                resourceId: resource.resourceId,
                resourceKey: resource.resourceKey,
                resourceType: resource.resourceType,
                status: "skipped",
              })),
            }),
          loadDbClientEffect: () => Effect.succeed({}),
        },
        receiptJson: JSON.stringify(receipt),
      })
    )

    expect(result).toMatchObject({
      data: {
        counts: { deleted: 0, failed: 1, skipped: 3 },
      },
      error: {
        code: "EXAMPLES_CLEANUP_PARTIAL_FAILURE",
      },
      ok: false,
    })
  })

  it("rejects oversized cleanup receipts before parsing or loading the database", async () => {
    let databaseLoads = 0
    const result = await runExamplesCleanupArtifactWorkflow({
      env,
      examplesLocalAdapter: {
        loadDbClientEffect: () =>
          Effect.sync(() => {
            databaseLoads += 1
            return {}
          }),
      },
      receiptJson: "x".repeat(50_000),
    })

    expect(databaseLoads).toBe(0)
    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_CLEANUP_RECEIPT_TOO_LARGE",
      },
      ok: false,
    })
  })

  it("refuses to materialize examples in production", async () => {
    const result = await runExamplesMaterializeArtifactWorkflow({
      env: {
        ...env,
        NODE_ENV: "production",
      },
      examplesLocalAdapter: {
        createSourceExampleEffect: () =>
          Effect.succeed({
            resolvedExample: buildResolvedExample("resolved_source"),
          }),
      },
      runId: "run-test-123",
    })

    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
      },
      ok: false,
    })
  })

  it("refuses to materialize examples in Vercel preview", async () => {
    const result = await runExamplesMaterializeArtifactWorkflow({
      env: {
        ...env,
        VERCEL_ENV: "preview",
      },
      examplesLocalAdapter: {
        createSourceExampleEffect: () =>
          Effect.succeed({
            resolvedExample: buildResolvedExample("resolved_source"),
          }),
      },
      runId: "run-test-123",
    })

    expect(result).toMatchObject({
      error: {
        code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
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
        const headers = new Headers(init?.headers)

        expect(readFetchInputUrl(input)).toBe(
          "https://api.example.test/workspaces?organizationId=org_123"
        )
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

    expect(result.command).toBe("workspaces list")
    expect(result.ok).toBe(false)
    if (result.ok) {
      throw new Error("Expected workspace list to fail.")
    }
    expect(result.error.message).toContain("Invalid CLI environment.")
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
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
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

function buildResolvedExample(id: string): ResolvedExample {
  return createResolvedExample({
    cleanupHints: [
      {
        operation: "delete",
        order: 1,
        resourceId: "org_123",
        resourceType: "organization",
      },
      {
        operation: "delete",
        order: 2,
        resourceId: "workspace_123",
        resourceType: "workspace",
      },
    ],
    createdAt: new Date("2026-05-27T00:00:00.000Z"),
    graph: {
      agentRunIds: ["agent_run_123"],
      chatIds: ["chat_123"],
      documentIds: ["doc_123"],
      evidenceClaimIds: ["eclaim_123"],
      exportArtifactIds: ["export_123"],
      organizationId: "org_123",
      resources: [
        {
          ownerPackage: "@repo/auth",
          resourceId: "org_123",
          resourceType: "organization",
        },
        {
          ownerPackage: "@repo/workspaces",
          resourceId: "workspace_123",
          resourceType: "workspace",
        },
      ],
      storageObjectIds: ["obj_source_123", "obj_export_123"],
      userIds: ["user_123"],
      workspaceId: "workspace_123",
    },
    id,
    name: "artifact-workflow",
  })
}

function buildCleanupReceipt() {
  const runId = "run-test-123"
  const resources = [
    {
      cleanupOrder: 1,
      ownerPackage: "@repo/workspaces",
      resourceId: "workspace_123",
      resourceType: "workspace",
    },
    {
      cleanupOrder: 2,
      ownerPackage: "@repo/auth",
      resourceId: `member_examples_int_${runId}`,
      resourceType: "member",
    },
    {
      cleanupOrder: 3,
      ownerPackage: "@repo/auth",
      resourceId: `user_examples_int_${runId}`,
      resourceType: "user",
    },
    {
      cleanupOrder: 4,
      ownerPackage: "@repo/auth",
      resourceId: `org_examples_int_${runId}`,
      resourceType: "organization",
    },
  ]
  const resolvedExample = createResolvedExample({
    cleanupHints: resources.map((resource) => ({
      operation: "delete",
      order: resource.cleanupOrder,
      resourceId: resource.resourceId,
      resourceType: resource.resourceType,
    })),
    createdAt: new Date("2026-07-10T00:00:00.000Z"),
    graph: {
      agentRunIds: [],
      chatIds: [],
      documentIds: [],
      evidenceClaimIds: [],
      exportArtifactIds: [],
      organizationId: `org_examples_int_${runId}`,
      resources: resources.map((resource) => ({
        ownerPackage: resource.ownerPackage,
        resourceId: resource.resourceId,
        resourceType: resource.resourceType,
      })),
      storageObjectIds: [],
      userIds: [`user_examples_int_${runId}`],
      workspaceId: "workspace_123",
    },
    id: `resolved_example_examples_int_${runId}`,
    name: "artifact-workflow",
  })

  return {
    cleanup: {
      cleanupHints: resolvedExample.metadata.cleanupHints,
      resources: resolvedExample.graph.resources,
    },
    environment: {
      harnessWorkspace: "test-workspace",
      nodeEnv: "test",
      safety: "local-development-only",
      vercelEnv: null,
    },
    example: {
      materializedResolvedExampleId: resolvedExample.id,
      name: resolvedExample.name,
      sourceResolvedExampleId: "resolved_example_source",
    },
    runId,
  }
}

async function withCurrentWorktreeDatabaseTarget<T>(
  databaseUrl: string,
  run: () => Promise<T>
): Promise<T> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "cli-current-worktree-db-"))
  const nested = path.join(root, "apps", "cli")
  const envPath = path.join(root, ".harness", "local", "resolved.env")
  const databaseName = decodeURI(new URL(databaseUrl).pathname.slice(1))
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(nested)

  try {
    await fs.mkdir(path.dirname(envPath), { recursive: true })
    await fs.mkdir(path.join(root, ".git"))
    await fs.mkdir(nested, { recursive: true })
    await fs.writeFile(
      envPath,
      [
        `DATABASE_URL=${databaseUrl}`,
        `HARNESS_APP_URL=${env.HARNESS_APP_URL}`,
        `HARNESS_DATABASE_NAME=${databaseName}`,
        `HARNESS_WORKSPACE=${env.HARNESS_WORKSPACE}`,
      ].join("\n")
    )

    return await run()
  } finally {
    cwd.mockRestore()
    await fs.rm(root, { force: true, recursive: true })
  }
}
