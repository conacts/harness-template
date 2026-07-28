import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { auditEvent, aiGeneration, organization, workspace } from "@repo/db/schema"
import {
  buildAiGeneration,
  buildOrganization,
  buildWorkspace,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import {
  aiAuditActions,
  recordAiGenerationCompletedAuditEffect,
  recordAiGenerationFailedAuditEffect,
} from "./audit/index.js"
import {
  AiAuditRecordError,
  AiGenerationNotFoundError,
  AiInputError,
  AiProviderError,
} from "./errors.js"
import { createAiGenerationReader } from "./generation-reader.js"
import { createFakeAiProvider } from "./providers/fake.js"
import { createDrizzleAiGenerationRepository } from "./repository.js"
import { createAiService } from "./service.js"
import { createDatabaseAiLifecycleTransactionRunner } from "./service/transactions/database.js"
import { createAiAuthorization } from "./testing/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("AI service transaction integration", () => {
  it("validates generation ownership through exact nullable workspace scope", async () => {
    const organizationRecord = await createTestOrganization("generation_reader")
    const otherOrganizationRecord = await createTestOrganization("generation_reader_other")
    const workspaceRecord = buildWorkspace({
      id: `workspace_ai_reader_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: organizationRecord.id,
    })
    const siblingWorkspaceRecord = buildWorkspace({
      id: `workspace_ai_reader_sibling_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: organizationRecord.id,
    })
    const workspaceGeneration = buildAiGeneration({
      id: `aigen_reader_workspace_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: organizationRecord.id,
      workspaceId: workspaceRecord.id,
    })
    const organizationGeneration = buildAiGeneration({
      id: `aigen_reader_org_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: organizationRecord.id,
      workspaceId: null,
    })
    await dbClient.db.insert(workspace).values([workspaceRecord, siblingWorkspaceRecord])
    await dbClient.db.insert(aiGeneration).values([workspaceGeneration, organizationGeneration])
    const reader = createAiGenerationReader()

    await Effect.runPromise(
      reader.validateGenerationScopeEffect({
        generationId: workspaceGeneration.id,
        organizationId: organizationRecord.id,
        workspaceId: workspaceRecord.id,
      })
    )
    await Effect.runPromise(
      reader.validateGenerationScopeEffect({
        generationId: organizationGeneration.id,
        organizationId: organizationRecord.id,
        workspaceId: null,
      })
    )

    for (const input of [
      {
        generationId: workspaceGeneration.id,
        organizationId: otherOrganizationRecord.id,
        workspaceId: workspaceRecord.id,
      },
      {
        generationId: workspaceGeneration.id,
        organizationId: organizationRecord.id,
        workspaceId: siblingWorkspaceRecord.id,
      },
      {
        generationId: workspaceGeneration.id,
        organizationId: organizationRecord.id,
        workspaceId: null,
      },
      {
        generationId: organizationGeneration.id,
        organizationId: organizationRecord.id,
        workspaceId: workspaceRecord.id,
      },
    ]) {
      const error = await Effect.runPromise(
        Effect.flip(reader.validateGenerationScopeEffect(input))
      )

      expect(error).toBeInstanceOf(AiGenerationNotFoundError)
    }
  })

  it("commits successful generation start, completion, and audit together", async () => {
    const organizationRecord = await createTestOrganization("success")
    const generationId = `ai_gen_tx_success_${crypto.randomUUID().slice(0, 8)}`
    const service = createAiService({
      createGenerationId: () => generationId,
      now: () => new Date("2026-05-23T12:00:00.000Z"),
    })

    const result = await Effect.runPromise(
      service.generateTextEffect({
        authorization: createAiAuthorization(organizationRecord.id),
        organizationId: organizationRecord.id,
        prompt: "Summarize the policy.",
        requestId: "request_ai_tx_success",
      })
    )
    const persistedGeneration = await getGeneration(generationId, organizationRecord.id)
    const auditEvents = await listGenerationAuditEvents(generationId, organizationRecord.id)

    expect(result.generation.status).toBe("completed")
    expect(persistedGeneration?.status).toBe("completed")
    expect(persistedGeneration?.outputHash).toBeTruthy()
    expect(persistedGeneration?.completedAt).toBeInstanceOf(Date)
    expect(auditEvents.map((event) => event.action).sort()).toEqual([
      aiAuditActions.generationCompleted,
      aiAuditActions.generationStarted,
    ])
  })

  it("rolls back pending generation creation when required start audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("start_rollback")
    const generationId = `ai_gen_tx_start_rollback_${crypto.randomUUID().slice(0, 8)}`
    let providerCalls = 0
    const service = createAiService({
      createGenerationId: () => generationId,
      now: () => new Date("2026-05-23T12:05:00.000Z"),
      provider: createFakeAiProvider({
        text: () => {
          providerCalls += 1

          return "provider should not run"
        },
      }),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.generateTextEffect({
          authorization: createAiAuthorization(organizationRecord.id),
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          prompt: "Summarize the policy.",
        })
      )
    )
    const persistedGeneration = await getGeneration(generationId, organizationRecord.id)
    const auditEvents = await listGenerationAuditEvents(generationId, organizationRecord.id)

    expect(error).toBeInstanceOf(AiAuditRecordError)
    expect(error._tag).toBe("AiAuditRecordError")
    expect(providerCalls).toBe(0)
    expect(persistedGeneration).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("commits failed generation status and audit when provider work fails", async () => {
    const organizationRecord = await createTestOrganization("provider_failure")
    const generationId = `ai_gen_tx_provider_failure_${crypto.randomUUID().slice(0, 8)}`
    const service = createAiService({
      createGenerationId: () => generationId,
      now: () => new Date("2026-05-23T12:10:00.000Z"),
      provider: createFakeAiProvider({
        text: () => {
          throw new Error("provider exploded")
        },
      }),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.generateTextEffect({
          authorization: createAiAuthorization(organizationRecord.id),
          organizationId: organizationRecord.id,
          prompt: "Summarize the policy.",
          requestId: "request_ai_tx_provider_failure",
        })
      )
    )
    const persistedGeneration = await getGeneration(generationId, organizationRecord.id)
    const auditEvents = await listGenerationAuditEvents(generationId, organizationRecord.id)

    expect(error).toBeInstanceOf(AiProviderError)
    expect(persistedGeneration?.status).toBe("failed")
    expect(persistedGeneration?.errorCode).toBe("AiProviderError")
    expect(persistedGeneration?.failedAt).toBeInstanceOf(Date)
    expect(auditEvents.map((event) => event.action).sort()).toEqual([
      aiAuditActions.generationFailed,
      aiAuditActions.generationStarted,
    ])
  })

  it("rejects workspace ids from another organization before persistence", async () => {
    const organizationRecord = await createTestOrganization("workspace_scope")
    const otherOrganizationRecord = await createTestOrganization("workspace_scope_other")
    const otherWorkspace = buildWorkspace({
      id: `workspace_ai_cross_org_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: otherOrganizationRecord.id,
    })
    const generationId = `ai_gen_tx_cross_org_workspace_${crypto.randomUUID().slice(0, 8)}`
    let providerCalls = 0
    const service = createAiService({
      createGenerationId: () => generationId,
      now: () => new Date("2026-05-23T12:12:00.000Z"),
      provider: createFakeAiProvider({
        text: () => {
          providerCalls += 1

          return "provider should not run"
        },
      }),
    })

    await dbClient.db.insert(workspace).values(otherWorkspace)

    const error = await Effect.runPromise(
      Effect.flip(
        service.generateTextEffect({
          authorization: createAiAuthorization(organizationRecord.id),
          organizationId: organizationRecord.id,
          prompt: "Summarize the policy.",
          requestId: "request_ai_tx_cross_org_workspace",
          workspaceId: otherWorkspace.id,
        })
      )
    )
    const persistedGeneration = await getGeneration(generationId, organizationRecord.id)

    expect(error).toBeInstanceOf(AiInputError)
    if (!(error instanceof AiInputError)) {
      throw new Error("Expected an AI input error.")
    }
    expect(error.field).toBe("workspaceId")
    expect(providerCalls).toBe(0)
    expect(persistedGeneration).toBeNull()
  })

  it("rolls back completed status when completed audit recording fails inside the runner", async () => {
    const organizationRecord = await createTestOrganization("complete_rollback")
    const generationId = `ai_gen_tx_complete_rollback_${crypto.randomUUID().slice(0, 8)}`
    await createPendingGeneration({
      generationId,
      organizationId: organizationRecord.id,
    })
    const runner = createDatabaseAiLifecycleTransactionRunner()

    const error = await Effect.runPromise(
      Effect.flip(
        runner(({ auditService, repository }) =>
          Effect.gen(function* () {
            const completed = yield* repository.completeGenerationEffect({
              generationId,
              organizationId: organizationRecord.id,
              values: {
                completedAt: new Date("2026-05-23T12:15:00.000Z"),
                outputHash: "output_hash",
                redactedOutputJson: {
                  outputKind: "text",
                },
              },
            })

            if (!completed) {
              return yield* Effect.fail(new AiGenerationNotFoundError({ generationId }))
            }

            yield* recordAiGenerationCompletedAuditEffect(auditService, {
              context: {
                requestId: " ",
              },
              generation: completed,
            })

            return completed
          })
        )
      )
    )
    const persistedGeneration = await getGeneration(generationId, organizationRecord.id)
    const completedAuditEvents = await listGenerationAuditEventsByAction({
      action: aiAuditActions.generationCompleted,
      generationId,
      organizationId: organizationRecord.id,
    })

    expect(error).toBeInstanceOf(AiAuditRecordError)
    expect(persistedGeneration?.status).toBe("pending")
    expect(persistedGeneration?.outputHash).toBeNull()
    expect(persistedGeneration?.completedAt).toBeNull()
    expect(completedAuditEvents).toEqual([])
  })

  it("rolls back failed status when failed audit recording fails inside the runner", async () => {
    const organizationRecord = await createTestOrganization("failed_rollback")
    const generationId = `ai_gen_tx_failed_rollback_${crypto.randomUUID().slice(0, 8)}`
    await createPendingGeneration({
      generationId,
      organizationId: organizationRecord.id,
    })
    const runner = createDatabaseAiLifecycleTransactionRunner()

    const error = await Effect.runPromise(
      Effect.flip(
        runner(({ auditService, repository }) =>
          Effect.gen(function* () {
            const failed = yield* repository.failGenerationEffect({
              generationId,
              organizationId: organizationRecord.id,
              values: {
                errorCode: "AiProviderError",
                errorMessage: "AI provider operation failed.",
                failedAt: new Date("2026-05-23T12:20:00.000Z"),
              },
            })

            if (!failed) {
              return yield* Effect.fail(new AiGenerationNotFoundError({ generationId }))
            }

            yield* recordAiGenerationFailedAuditEffect(auditService, {
              context: {
                requestId: " ",
              },
              generation: failed,
            })

            return failed
          })
        )
      )
    )
    const persistedGeneration = await getGeneration(generationId, organizationRecord.id)
    const failedAuditEvents = await listGenerationAuditEventsByAction({
      action: aiAuditActions.generationFailed,
      generationId,
      organizationId: organizationRecord.id,
    })

    expect(error).toBeInstanceOf(AiAuditRecordError)
    expect(persistedGeneration?.status).toBe("pending")
    expect(persistedGeneration?.errorCode).toBeNull()
    expect(persistedGeneration?.errorMessage).toBeNull()
    expect(persistedGeneration?.failedAt).toBeNull()
    expect(failedAuditEvents).toEqual([])
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_ai_service_${label}_${runId}`,
    slug: `ai-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

async function createPendingGeneration(input: {
  readonly generationId: string
  readonly organizationId: string
}) {
  const repository = createDrizzleAiGenerationRepository(dbClient.db)

  return Effect.runPromise(
    repository.createGenerationEffect({
      createdAt: new Date("2026-05-23T12:14:00.000Z"),
      id: input.generationId,
      inputHash: "input_hash",
      mode: "fake",
      model: "fake-model",
      modelProfile: "default",
      operationKind: "generate_text",
      organizationId: input.organizationId,
      provider: "fake",
      redactedInputJson: {
        promptHash: "input_hash",
      },
      startedAt: new Date("2026-05-23T12:14:00.000Z"),
      status: "pending",
      updatedAt: new Date("2026-05-23T12:14:00.000Z"),
    })
  )
}

async function getGeneration(generationId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(aiGeneration)
    .where(and(eq(aiGeneration.id, generationId), eq(aiGeneration.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

function listGenerationAuditEvents(generationId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, organizationId),
        eq(auditEvent.resourceId, generationId),
        eq(auditEvent.resourceType, "ai_generation")
      )
    )
}

function listGenerationAuditEventsByAction(input: {
  readonly action: string
  readonly generationId: string
  readonly organizationId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, input.organizationId),
        eq(auditEvent.action, input.action),
        eq(auditEvent.resourceId, input.generationId),
        eq(auditEvent.resourceType, "ai_generation")
      )
    )
}
