import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod"

import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { aiAuditActions } from "./audit/index.js"
import { createAiEnv } from "./env.js"
import {
  AiAuditRecordError,
  AiConfigurationError,
  AiInputError,
  AiOutputValidationError,
  AiProviderError,
} from "./errors.js"
import { createSha256Hash } from "./hash.js"
import { createFakeAiProvider } from "./providers/fake.js"
import { createAiService } from "./service.js"
import { createMemoryAiGenerationRepository, aiTestDate } from "./testing/index.js"

describe("createAiService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createAiService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        defaultMode: "fake",
        defaultModelProfile: "default",
        ok: true,
        packageName: "@repo/ai",
      })
    })
  )

  it.effect("returns injected runtime configuration", () =>
    Effect.gen(function* () {
      const service = createAiService({
        aiEnv: createAiEnv({
          AI_MODE: "recorded",
          AI_MODEL_PROFILE: "document-ocr",
        }),
      })

      const result = yield* service.getRuntimeConfigEffect()

      assert.deepStrictEqual(result, {
        defaultMode: "recorded",
        defaultModelProfile: "document-ocr",
      })
    })
  )

  it.effect("generates deterministic fake text and records a completed generation", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_text_1",
        audit: audit.service,
        getRepository: () => repository,
        now: () => aiTestDate,
      })
      const result = yield* service.generateTextEffect({
        correlationId: " corr_1 ",
        organizationId: " org_1 ",
        prompt: " Summarize the policy. ",
      })
      const promptHash = createSha256Hash("Summarize the policy.")
      const generations = repository.listGenerations()
      const auditEvents = yield* audit.service.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
        resource: {
          id: "ai_gen_text_1",
          type: "ai_generation",
        },
      })

      assert.strictEqual(result.text, `Fake AI response (default): ${promptHash.slice(0, 19)}`)
      assert.strictEqual(result.generation.id, "ai_gen_text_1")
      assert.strictEqual(result.generation.status, "completed")
      assert.strictEqual(result.generation.operationKind, "generate_text")
      assert.strictEqual(result.generation.provider, "fake")
      assert.strictEqual(result.generation.model, "fake-model")
      assert.strictEqual(result.generation.modelProfile, "default")
      assert.strictEqual(result.generation.organizationId, "org_1")
      assert.strictEqual(result.generation.correlationId, "corr_1")
      assert.deepStrictEqual(result.generation.redactedInputJson, {
        promptHash,
        promptLength: "Summarize the policy.".length,
      })
      assert.strictEqual(result.generation.inputHash, promptHash)
      assert.strictEqual(result.generation.outputHash, createSha256Hash(result.text))
      assert.strictEqual(generations.length, 1)
      assert.strictEqual(generations[0]?.status, "completed")
      assert.deepStrictEqual(auditEvents.map((event) => event.action).sort(), [
        aiAuditActions.generationCompleted,
        aiAuditActions.generationStarted,
      ])
    })
  )

  it.effect("does not persist raw prompt or output content in generation rows", () =>
    Effect.gen(function* () {
      const rawPrompt = "Customer secret prompt: ACME contract value is 12345."
      const rawOutput = "Customer secret output: renewal risk is high."
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_retention_1",
        audit: createTestAuditHarness().service,
        getRepository: () => repository,
        now: () => aiTestDate,
        provider: createFakeAiProvider({
          text: rawOutput,
        }),
      })
      const result = yield* service.generateTextEffect({
        organizationId: "org_1",
        prompt: rawPrompt,
        redactedInputMetadata: {
          source: "unit-test",
        },
      })
      const serializedGeneration = JSON.stringify(result.generation)

      assert.strictEqual(result.text, rawOutput)
      assert.strictEqual(result.generation.inputHash, createSha256Hash(rawPrompt))
      assert.strictEqual(result.generation.outputHash, createSha256Hash(rawOutput))
      assert.deepStrictEqual(result.generation.redactedInputJson, {
        promptHash: createSha256Hash(rawPrompt),
        promptLength: rawPrompt.length,
        source: "unit-test",
      })
      assert.deepStrictEqual(result.generation.redactedOutputJson, {
        outputHash: createSha256Hash(rawOutput),
        outputKind: "text",
        outputLength: rawOutput.length,
      })
      assert.strictEqual(serializedGeneration.includes(rawPrompt), false)
      assert.strictEqual(serializedGeneration.includes(rawOutput), false)
    })
  )

  it.effect("records externally executed model calls through the generation ledger", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_external_1",
        audit: audit.service,
        getRepository: () => repository,
        now: () => aiTestDate,
      })
      const started = yield* service.startExternalGenerationEffect({
        model: "openai/gpt-5.4",
        modelProfile: "agent-fast",
        organizationId: "org_1",
        prompt: "Run an agent step.",
        promptId: "agent.workflow-agent.step",
        promptVersion: "v1",
        provider: "vercel-ai-gateway",
        redactedInputMetadata: {
          agentRunId: "agent_run_1",
          stepNumber: 0,
        },
      })
      const completed = yield* service.completeExternalGenerationEffect({
        generationId: started.generation.id,
        organizationId: "org_1",
        outputText: "Done.",
        providerMetadata: {
          responseId: "response_1",
        },
        redactedOutputMetadata: {
          agentRunId: "agent_run_1",
          stepNumber: 0,
        },
        startedAt: started.generation.startedAt ?? started.generation.createdAt,
        usage: {
          inputTokens: 4,
          outputTokens: 2,
          totalTokens: 6,
        },
      })
      const generation = repository.listGenerations()[0]
      const auditEvents = yield* audit.service.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
        resource: {
          id: "ai_gen_external_1",
          type: "ai_generation",
        },
      })

      assert.strictEqual(started.generation.status, "pending")
      assert.strictEqual(completed.generation.status, "completed")
      assert.strictEqual(generation?.model, "openai/gpt-5.4")
      assert.strictEqual(generation?.provider, "vercel-ai-gateway")
      assert.strictEqual(generation?.inputTokens, 4)
      assert.strictEqual(generation?.outputTokens, 2)
      assert.strictEqual(generation?.totalTokens, 6)
      assert.deepStrictEqual(generation?.redactedInputJson, {
        agentRunId: "agent_run_1",
        promptHash: createSha256Hash("Run an agent step."),
        promptLength: "Run an agent step.".length,
        stepNumber: 0,
      })
      assert.deepStrictEqual(generation?.redactedOutputJson, {
        agentRunId: "agent_run_1",
        outputHash: createSha256Hash("Done."),
        outputKind: "text",
        outputLength: "Done.".length,
        stepNumber: 0,
      })
      assert.deepStrictEqual(auditEvents.map((event) => event.action).sort(), [
        aiAuditActions.generationCompleted,
        aiAuditActions.generationStarted,
      ])
    })
  )

  it.effect(
    "records workspace-scoped generations when the workspace belongs to the organization",
    () =>
      Effect.gen(function* () {
        const repository = createMemoryAiGenerationRepository({
          workspaceLinks: [
            {
              id: "workspace_1",
              organizationId: "org_1",
            },
          ],
        })
        const service = createAiService({
          createGenerationId: () => "ai_gen_workspace_1",
          audit: createTestAuditHarness().service,
          getRepository: () => repository,
          now: () => aiTestDate,
        })
        const result = yield* service.generateTextEffect({
          organizationId: "org_1",
          prompt: "Summarize the policy.",
          workspaceId: "workspace_1",
        })

        assert.strictEqual(result.generation.workspaceId, "workspace_1")
        assert.strictEqual(result.generation.organizationId, "org_1")
        assert.strictEqual(result.generation.status, "completed")
      })
  )

  it.effect("rejects cross-organization workspace ids before provider work", () =>
    Effect.gen(function* () {
      let providerCalls = 0
      const repository = createMemoryAiGenerationRepository({
        workspaceLinks: [
          {
            id: "workspace_other",
            organizationId: "org_other",
          },
        ],
      })
      const service = createAiService({
        createGenerationId: () => "ai_gen_cross_org_workspace_1",
        audit: createTestAuditHarness().service,
        getRepository: () => repository,
        now: () => aiTestDate,
        provider: createFakeAiProvider({
          text: () => {
            providerCalls += 1

            return "provider should not run"
          },
        }),
      })
      const error = yield* Effect.flip(
        service.generateTextEffect({
          organizationId: "org_1",
          prompt: "Summarize the policy.",
          workspaceId: "workspace_other",
        })
      )

      assert.instanceOf(error, AiInputError)
      assert.strictEqual(error.field, "workspaceId")
      assert.strictEqual(providerCalls, 0)
      assert.strictEqual(repository.listGenerations().length, 0)
    })
  )

  it.effect("reuses custom repositories across direct lifecycle transitions", () =>
    Effect.gen(function* () {
      const repositories: ReturnType<typeof createMemoryAiGenerationRepository>[] = []
      const service = createAiService({
        createGenerationId: () => "ai_gen_custom_repository_1",
        audit: createTestAuditHarness().service,
        getRepository: () => {
          const repository = createMemoryAiGenerationRepository()

          repositories.push(repository)

          return repository
        },
        now: () => aiTestDate,
      })
      const result = yield* service.generateTextEffect({
        organizationId: "org_1",
        prompt: "Generate text.",
      })

      assert.strictEqual(result.generation.status, "completed")
      assert.strictEqual(repositories.length, 1)
      assert.strictEqual(repositories[0]?.listGenerations()[0]?.status, "completed")
    })
  )

  it.effect("generates deterministic fake objects and validates the result shape", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_object_1",
        audit: audit.service,
        getRepository: () => repository,
        now: () => aiTestDate,
      })
      const result = yield* service.generateObjectEffect({
        modelProfile: " document-ocr ",
        organizationId: "org_1",
        prompt: "Extract document title",
        schema: z.object({
          modelProfile: z.literal("document-ocr"),
          promptHash: z.string(),
          result: z.literal("fake"),
        }),
      })

      assert.deepStrictEqual(result.value, {
        modelProfile: "document-ocr",
        promptHash: createSha256Hash("Extract document title"),
        result: "fake",
      })
      assert.strictEqual(result.generation.status, "completed")
      assert.strictEqual(result.generation.operationKind, "generate_object")
      assert.strictEqual(result.generation.modelProfile, "document-ocr")
      assert.deepStrictEqual(result.generation.redactedOutputJson, {
        outputHash: result.generation.outputHash,
        outputKind: "object",
      })
    })
  )

  it.effect("fails the generation when fake object output does not match the schema", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_bad_object_1",
        audit: audit.service,
        getRepository: () => repository,
        now: () => aiTestDate,
        provider: createFakeAiProvider({
          object: {
            unsupported: true,
          },
        }),
      })
      const error = yield* Effect.flip(
        service.generateObjectEffect({
          organizationId: "org_1",
          prompt: "Extract title",
          schema: z.object({
            title: z.string(),
          }),
        })
      )
      const generation = repository.listGenerations()[0]
      const auditEvents = yield* audit.service.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
        resource: {
          id: "ai_gen_bad_object_1",
          type: "ai_generation",
        },
      })

      assert.instanceOf(error, AiOutputValidationError)
      assert.strictEqual(generation?.status, "failed")
      assert.strictEqual(generation?.errorCode, "AiOutputValidationError")
      assert.strictEqual(generation?.errorMessage, error.message)
      assert.deepStrictEqual(generation?.providerMetadataJson, {
        fake: true,
        promptHash: createSha256Hash("Extract title"),
      })
      assert.deepStrictEqual(auditEvents.map((event) => event.action).sort(), [
        aiAuditActions.generationFailed,
        aiAuditActions.generationStarted,
      ])
    })
  )

  it.effect("records provider failures without persisting raw provider causes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_provider_failure_1",
        audit: audit.service,
        getRepository: () => repository,
        now: () => aiTestDate,
        provider: createFakeAiProvider({
          text: () => {
            throw new Error("Provider leaked sk_test_secret")
          },
        }),
      })
      const error = yield* Effect.flip(
        service.generateTextEffect({
          organizationId: "org_1",
          prompt: "Generate text",
        })
      )
      const generation = repository.listGenerations()[0]
      const auditEvents = yield* audit.service.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
        resource: {
          id: "ai_gen_provider_failure_1",
          type: "ai_generation",
        },
      })

      assert.instanceOf(error, AiProviderError)
      assert.strictEqual(generation?.status, "failed")
      assert.strictEqual(generation?.errorCode, "AiProviderError")
      assert.strictEqual(
        generation?.errorMessage,
        "AI provider operation failed: fake.generateText."
      )
      assert.strictEqual(JSON.stringify(generation).includes("sk_test_secret"), false)
      assert.deepStrictEqual(auditEvents.map((event) => event.action).sort(), [
        aiAuditActions.generationFailed,
        aiAuditActions.generationStarted,
      ])
    })
  )

  it.effect("fails loudly when live mode has no AI Gateway configuration", () =>
    Effect.gen(function* () {
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        aiEnv: createAiEnv({
          AI_MODE: "live",
        }),
        audit: createTestAuditHarness().service,
        getRepository: () => repository,
      })
      const error = yield* Effect.flip(
        service.generateTextEffect({
          organizationId: "org_1",
          prompt: "Generate text",
        })
      )

      assert.instanceOf(error, AiConfigurationError)
      assert.strictEqual(repository.listGenerations().length, 0)
    })
  )

  it.effect("rejects invalid per-call model profiles before provider resolution", () =>
    Effect.gen(function* () {
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        aiEnv: createAiEnv({
          AI_MODE: "live",
        }),
        audit: createTestAuditHarness().service,
        getRepository: () => repository,
      })
      const error = yield* Effect.flip(
        service.generateTextEffect({
          modelProfile: "Document OCR",
          organizationId: "org_1",
          prompt: "Generate text",
        })
      )

      assert.instanceOf(error, AiInputError)
      assert.strictEqual(error.field, "modelProfile")
      assert.strictEqual(repository.listGenerations().length, 0)
    })
  )

  it.effect("fails before provider work when started audit cannot be recorded", () =>
    Effect.gen(function* () {
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_audit_failure_1",
        audit: createFailingAuditService(),
        getRepository: () => repository,
        now: () => aiTestDate,
        provider: createFakeAiProvider({
          text: () => {
            throw new Error("provider should not run when started audit fails")
          },
        }),
      })
      const error = yield* Effect.flip(
        service.generateTextEffect({
          organizationId: "org_1",
          prompt: "Generate text",
        })
      )
      const generation = repository.listGenerations()[0]

      assert.instanceOf(error, AiAuditRecordError)
      assert.strictEqual(generation?.status, "pending")
      assert.strictEqual(generation?.outputHash, null)
    })
  )

  it.effect("fails service success when completed audit cannot be recorded", () =>
    Effect.gen(function* () {
      const repository = createMemoryAiGenerationRepository()
      const service = createAiService({
        createGenerationId: () => "ai_gen_completed_audit_failure_1",
        audit: createAuditServiceFailingOnAction(aiAuditActions.generationCompleted),
        getRepository: () => repository,
        now: () => aiTestDate,
      })
      const error = yield* Effect.flip(
        service.generateTextEffect({
          organizationId: "org_1",
          prompt: "Generate text",
        })
      )
      const generation = repository.listGenerations()[0]

      assert.instanceOf(error, AiAuditRecordError)
      assert.strictEqual(generation?.status, "completed")
      assert.notStrictEqual(generation?.outputHash, null)
    })
  )
})

function createTestAuditHarness() {
  const repository = createMemoryAuditEventRepository({
    now: () => aiTestDate,
  })
  const service = createAuditService({
    createId: createAuditEventIdFactory(),
    getRepository: () => repository,
    now: () => aiTestDate,
  })

  return {
    repository,
    service,
  }
}

function createAuditEventIdFactory(): () => string {
  let index = 0

  return () => {
    index += 1

    return `audit_ai_${index}`
  }
}

function createFailingAuditService(): AuditService {
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "audit",
        message: "Audit is unavailable.",
      })
    )

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: () => Effect.succeed([]),
    listAuditEventsEffect: () => Effect.succeed([]),
    recordAuditEventEffect: fail,
  } satisfies AuditService
}

function createAuditServiceFailingOnAction(action: string): AuditService {
  const audit = createTestAuditHarness().service
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "action",
        message: `Audit action ${action} is unavailable.`,
      })
    )

  return {
    checkHealthEffect: audit.checkHealthEffect,
    getResourceTimelineEffect: audit.getResourceTimelineEffect,
    listAuditEventsEffect: audit.listAuditEventsEffect,
    recordAuditEventEffect: (input) =>
      input.action === action ? fail() : audit.recordAuditEventEffect(input),
  } satisfies AuditService
}
