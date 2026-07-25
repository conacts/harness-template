import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod"

import type { AuditService } from "@repo/audit"
import { createAuditTestHarness } from "@repo/audit/testing"

import {
  aiAuditActions,
  AiInputError,
  AiProviderError,
  createAiService,
  type AiProvider,
  type RunAiLifecycleTransactionEffect,
} from "./index.js"
import type { AiGenerationRepository } from "./repository.js"
import {
  aiTestDate,
  createAiAuthorization,
  createMemoryAiGenerationRepository,
} from "./testing/index.js"

describe("AI persistence modes", () => {
  it.effect(
    "runs only lifecycle persistence and audit work inside a custom transaction callback",
    () =>
      Effect.gen(function* () {
        let insideTransaction = false
        let transactionCalls = 0
        const returnedClockDates: Date[] = []
        const metadataGetterStates: boolean[] = []
        const callerMetadataSource = { label: "caller-before" }
        const providerMetadataSource = { label: "provider-before" }
        const callerActor = { id: "user-before", type: "user" as const }
        const callerAuditContext = { correlationId: "correlation-before" }
        const assertInsideTransaction = (operation: string) => {
          assert.strictEqual(insideTransaction, true, `${operation} must run inside the callback`)
        }
        const assertOutsideTransaction = (operation: string) => {
          assert.strictEqual(insideTransaction, false, `${operation} must run outside the callback`)
        }
        const store = createMemoryAiGenerationRepository({
          workspaceLinks: [{ id: "workspace_1", organizationId: "org_1" }],
        })
        const rootRepository = {
          ...store,
          aiGenerationBelongsToScopeEffect: (input) => {
            assertOutsideTransaction("root generation scope read")
            return store.aiGenerationBelongsToScopeEffect(input)
          },
          aiWorkspaceBelongsToOrganizationEffect: (input) => {
            assertOutsideTransaction("root workspace ownership read")
            return store.aiWorkspaceBelongsToOrganizationEffect(input)
          },
        } satisfies AiGenerationRepository
        const transactionRepository = {
          ...store,
          aiWorkspaceBelongsToOrganizationEffect: (input) => {
            assertInsideTransaction("transaction workspace ownership read")
            return store.aiWorkspaceBelongsToOrganizationEffect(input)
          },
          completeGenerationEffect: (input) => {
            assertInsideTransaction("generation completion")
            return store.completeGenerationEffect(input)
          },
          createGenerationEffect: (input) => {
            assertInsideTransaction("generation creation")
            return store.createGenerationEffect(input)
          },
          failGenerationEffect: (input) => {
            assertInsideTransaction("generation failure")
            return store.failGenerationEffect(input)
          },
        } satisfies AiGenerationRepository
        const audit = createAuditTestHarness({ now: () => aiTestDate })
        const transactionAuditService: AuditService = {
          ...audit.auditService,
          recordAuditEventEffect: (input) => {
            assertInsideTransaction("audit write")
            return audit.auditService.recordAuditEventEffect(input)
          },
        }
        const runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect = (run) =>
          Effect.gen(function* () {
            assertOutsideTransaction("transaction entry")
            const transactionIndex = transactionCalls
            transactionCalls += 1
            returnedClockDates.at(-1)?.setUTCFullYear(2099)

            if (transactionIndex === 0) {
              callerMetadataSource.label = "caller-after"
            } else {
              providerMetadataSource.label = "provider-after"
            }

            insideTransaction = true

            return yield* run({
              auditService: transactionAuditService,
              repository: transactionRepository,
            })
          }).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                insideTransaction = false
              })
            )
          )
        const provider = createSentinelProvider(assertOutsideTransaction, {
          metadata: {
            get nested() {
              metadataGetterStates.push(insideTransaction)

              return {
                get label() {
                  metadataGetterStates.push(insideTransaction)
                  return providerMetadataSource.label
                },
              }
            },
          },
          onSelectModel: () => {
            callerActor.id = "user-after"
            callerAuditContext.correlationId = "correlation-after"
          },
        })
        const service = createAiService({
          createGenerationId: () => {
            assertOutsideTransaction("generation ID creation")
            return "ai_gen_custom_transaction_1"
          },
          getRepository: () => {
            assertOutsideTransaction("root repository resolution")
            return rootRepository
          },
          now: () => {
            assertOutsideTransaction("lifecycle clock")
            const returnedDate = new Date(aiTestDate.getTime())

            returnedClockDates.push(returnedDate)
            return returnedDate
          },
          persistenceMode: "custom-transaction",
          provider,
          runLifecycleTransactionEffect,
        })
        const result = yield* service.generateObjectEffect({
          actor: callerActor,
          authorization: createAiAuthorization("org_1"),
          context: callerAuditContext,
          organizationId: "org_1",
          prompt: "Extract a title.",
          redactedInputMetadata: {
            get nested() {
              metadataGetterStates.push(insideTransaction)

              return {
                get label() {
                  metadataGetterStates.push(insideTransaction)
                  return callerMetadataSource.label
                },
              }
            },
          },
          schema: z.object({
            title: z.string().refine((value) => {
              assertOutsideTransaction("output schema validation")
              return value.length > 0
            }),
          }),
          workspaceId: "workspace_1",
        })
        const auditEvents = yield* audit.auditService.listAuditEventsEffect({
          limit: 10,
          organizationId: "org_1",
          resource: {
            id: result.generation.id,
            type: "ai_generation",
          },
        })

        assert.strictEqual(result.generation.status, "completed")
        assert.strictEqual(store.listGenerations()[0]?.status, "completed")
        assert.strictEqual(result.generation.startedAt?.getTime(), aiTestDate.getTime())
        assert.strictEqual(result.generation.completedAt?.getTime(), aiTestDate.getTime())
        assert.deepStrictEqual(result.generation.redactedInputJson, {
          nested: { label: "caller-before" },
          promptHash: result.generation.inputHash,
          promptLength: "Extract a title.".length,
        })
        assert.deepStrictEqual(result.generation.providerMetadataJson, {
          nested: { label: "provider-before" },
        })
        assert.strictEqual(transactionCalls, 2)
        assert.deepStrictEqual(metadataGetterStates, [false, false, false, false])
        assert.ok(auditEvents.every((event) => event.actorId === "user-before"))
        assert.ok(auditEvents.every((event) => event.correlationId === "correlation-before"))
        assert.deepStrictEqual(auditEvents.map((event) => event.action).sort(), [
          aiAuditActions.generationCompleted,
          aiAuditActions.generationStarted,
        ])

        const compileNarrowLifecycleRepositorySurface = () => {
          void runLifecycleTransactionEffect(({ repository }) => {
            // @ts-expect-error Lifecycle callbacks intentionally exclude root-only scope reads.
            void repository.aiGenerationBelongsToScopeEffect({
              generationId: "ai_gen_custom_transaction_1",
              organizationId: "org_1",
              workspaceId: "workspace_1",
            })

            return Effect.void
          })
        }
        void compileNarrowLifecycleRepositorySurface
      })
  )

  it("rejects incoherent persistence option combinations synchronously", () => {
    const repository = createMemoryAiGenerationRepository()
    const audit = createAuditTestHarness().auditService
    const runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect = (run) =>
      run({
        auditService: audit,
        repository,
      })
    const invalidOptions: readonly unknown[] = [
      { audit },
      { getRepository: () => repository },
      { runLifecycleTransactionEffect },
      { audit, persistenceMode: "database" },
      { getRepository: () => repository, persistenceMode: "database" },
      { persistenceMode: "database", runLifecycleTransactionEffect },
      { persistenceMode: "direct", runLifecycleTransactionEffect },
      { getRepository: repository, persistenceMode: "direct" },
      {
        audit,
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      },
      {
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
      },
      {
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      },
      { persistenceMode: "unsupported" },
    ]

    for (const options of invalidOptions) {
      assert.throws(() => Reflect.apply(createAiService, undefined, [options]), TypeError)
    }
  })

  it("accepts each coherent persistence option shape through the public root", () => {
    const repository = createMemoryAiGenerationRepository()
    const audit = createAuditTestHarness().auditService
    const runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect = (run) =>
      run({
        auditService: audit,
        repository,
      })

    assert.doesNotThrow(() => {
      createAiService()
      createAiService({ persistenceMode: "database" })
      createAiService({ persistenceMode: "direct" })
      createAiService({
        audit,
        persistenceMode: "direct",
      })
      createAiService({
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      createAiService({
        audit,
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      createAiService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
    })

    const compilePersistenceOptionMatrix = () => {
      const createTypedAiService: typeof createAiService = createAiService

      createTypedAiService()
      createTypedAiService({ persistenceMode: "database" })
      createTypedAiService({ persistenceMode: "direct" })
      createTypedAiService({ audit, persistenceMode: "direct" })
      createTypedAiService({
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      createTypedAiService({
        audit,
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      createTypedAiService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })

      // @ts-expect-error Persistence overrides require an explicit non-database mode.
      createTypedAiService({ audit })
      // @ts-expect-error Persistence overrides require an explicit non-database mode.
      createTypedAiService({ getRepository: () => repository })
      // @ts-expect-error A custom runner requires explicit custom-transaction mode.
      createTypedAiService({ runLifecycleTransactionEffect })
      // @ts-expect-error Database mode owns its Audit service.
      createTypedAiService({ audit, persistenceMode: "database" })
      createTypedAiService({
        getRepository: () => repository,
        // @ts-expect-error Database mode owns its repository.
        persistenceMode: "database",
      })
      createTypedAiService({
        persistenceMode: "database",
        // @ts-expect-error Database mode owns its lifecycle runner.
        runLifecycleTransactionEffect,
      })
      createTypedAiService({
        persistenceMode: "direct",
        // @ts-expect-error Direct mode does not accept a lifecycle runner.
        runLifecycleTransactionEffect,
      })
      // @ts-expect-error A repository resolver must be callable.
      createTypedAiService({ getRepository: repository, persistenceMode: "direct" })
      // @ts-expect-error Custom transaction mode requires a lifecycle runner.
      createTypedAiService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
      })
      // @ts-expect-error Custom transaction mode requires a root repository resolver.
      createTypedAiService({
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
      createTypedAiService({
        audit,
        getRepository: () => repository,
        // @ts-expect-error The custom runner supplies transaction-scoped Audit.
        persistenceMode: "custom-transaction",
        // @ts-expect-error Custom mode cannot combine a standalone Audit service and runner.
        runLifecycleTransactionEffect,
      })
      // @ts-expect-error Unsupported persistence modes fail closed.
      createTypedAiService({ persistenceMode: "unsupported" })
    }
    void compilePersistenceOptionMatrix
  })

  it.effect("rejects invalid caller and provider metadata outside lifecycle callbacks", () =>
    Effect.gen(function* () {
      let insideTransaction = false
      let transactionCalls = 0
      const providerMetadataGetterStates: boolean[] = []
      const repository = createMemoryAiGenerationRepository()
      const audit = createAuditTestHarness({ now: () => aiTestDate })
      const runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect = (run) =>
        Effect.gen(function* () {
          transactionCalls += 1
          insideTransaction = true

          return yield* run({
            auditService: audit.auditService,
            repository,
          })
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              insideTransaction = false
            })
          )
        )
      const invalidCallerService = createAiService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
      const callerError = yield* Effect.flip(
        invalidCallerService.generateTextEffect({
          authorization: createAiAuthorization("org_1"),
          organizationId: "org_1",
          prompt: "Reject invalid caller metadata.",
          redactedInputMetadata: {
            invalid: 1n,
          },
        })
      )

      assert.instanceOf(callerError, AiInputError)
      assert.strictEqual(callerError.field, "redactedInputMetadata")
      assert.strictEqual(transactionCalls, 0)

      const invalidProviderService = createAiService({
        createGenerationId: () => "ai_gen_invalid_provider_metadata",
        getRepository: () => repository,
        now: () => aiTestDate,
        persistenceMode: "custom-transaction",
        provider: createSentinelProvider(
          () => {
            assert.strictEqual(insideTransaction, false)
          },
          {
            metadata: {
              get invalid() {
                providerMetadataGetterStates.push(insideTransaction)
                return 1n
              },
            },
          }
        ),
        runLifecycleTransactionEffect,
      })
      const providerError = yield* Effect.flip(
        invalidProviderService.generateTextEffect({
          authorization: createAiAuthorization("org_1"),
          organizationId: "org_1",
          prompt: "Reject invalid provider metadata.",
        })
      )
      const generation = repository.listGenerations()[0]

      assert.instanceOf(providerError, AiProviderError)
      assert.strictEqual(providerError.operation, "snapshotMetadata")
      assert.deepStrictEqual(providerMetadataGetterStates, [false])
      assert.strictEqual(transactionCalls, 2)
      assert.strictEqual(generation?.status, "failed")
      assert.strictEqual(generation?.providerMetadataJson, null)
    })
  )

  it("memoizes one in-flight repository resolution across concurrent operations", async () => {
    const repository = createMemoryAiGenerationRepository()
    const audit = createAuditTestHarness({ now: () => aiTestDate })
    let repositoryCalls = 0
    let generationIndex = 0
    let releaseRepository!: () => void
    const repositoryGate = new Promise<void>((resolve) => {
      releaseRepository = resolve
    })
    const service = createAiService({
      audit: audit.auditService,
      createGenerationId: () => {
        generationIndex += 1
        return `ai_gen_concurrent_${String(generationIndex)}`
      },
      getRepository: async () => {
        repositoryCalls += 1
        await repositoryGate
        return repository
      },
      now: () => aiTestDate,
      persistenceMode: "direct",
    })
    const first = Effect.runPromise(
      service.generateTextEffect({
        authorization: createAiAuthorization("org_1"),
        organizationId: "org_1",
        prompt: "First concurrent generation.",
      })
    )
    const second = Effect.runPromise(
      service.generateTextEffect({
        authorization: createAiAuthorization("org_1"),
        organizationId: "org_1",
        prompt: "Second concurrent generation.",
      })
    )

    await new Promise<void>((resolve) => {
      setImmediate(resolve)
    })
    assert.strictEqual(repositoryCalls, 1)

    releaseRepository()
    const results = await Promise.all([first, second])

    assert.strictEqual(results.length, 2)
    assert.strictEqual(repository.listGenerations().length, 2)
    assert.strictEqual(repositoryCalls, 1)
  })
})

function createSentinelProvider(
  assertOutsideTransaction: (operation: string) => void,
  options: {
    readonly metadata?: Readonly<Record<string, unknown>>
    readonly onSelectModel?: () => void
  } = {}
): AiProvider {
  return {
    generateObjectEffect: () =>
      Effect.sync(() => {
        assertOutsideTransaction("provider object generation")

        return {
          metadata: options.metadata ?? { source: "sentinel" },
          value: { title: "Outside the callback" },
        }
      }),
    generateTextEffect: () =>
      Effect.sync(() => {
        assertOutsideTransaction("provider text generation")

        return {
          metadata: options.metadata,
          text: "Outside the callback",
        }
      }),
    get mode(): AiProvider["mode"] {
      assertOutsideTransaction("provider mode snapshot")
      return "fake"
    },
    get name() {
      assertOutsideTransaction("provider name snapshot")
      return "sentinel"
    },
    selectModelEffect: () =>
      Effect.sync(() => {
        assertOutsideTransaction("provider model selection")
        options.onSelectModel?.()
        return "sentinel-model"
      }),
  }
}
