import { assert, describe, it } from "@effect/vitest"
import { AuditRepositoryError, createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"

import {
  ChatAuditRecordError,
  createChatService,
  type ChatAccessAuthorizationInput,
  type ChatActor,
  type ChatExecutionLinkValidator,
  type ChatLinkedResourceValidator,
  type ChatOrganizationContext,
  type ChatPersistenceMode,
  type ChatRepositoryResolver,
  type RunChatLifecycleTransactionEffect,
} from "../index.js"
import { chatAuditActions } from "../audit/index.js"
import {
  chatTestDate,
  createMemoryChatRepository,
  type MemoryChatRepository,
} from "../testing/index.js"

describe("chat service persistence", () => {
  it.effect("routes root, external, and lifecycle work through custom persistence boundaries", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository({
        now: () => chatTestDate,
      })
      const baseAuditService = createAuditService({
        createId: createSequenceId("audit_chat_persistence"),
        getRepository: () => auditRepository,
        now: () => chatTestDate,
      })
      const store = createMemoryChatRepository({
        now: () => chatTestDate,
      })
      let insideRunner = false
      let runnerCallCount = 0
      let traceAttachment = false
      let traceCitation = false
      const attachmentTrace: string[] = []
      const auditStates: boolean[] = []
      const citationTrace: string[] = []
      const executionLinkStates: boolean[] = []
      const lifecycleReadStates: Array<{
        readonly operation: string
        readonly state: boolean
      }> = []
      const lifecycleWriteStates: Array<{
        readonly operation: string
        readonly state: boolean
      }> = []
      const linkedResourceStates: boolean[] = []
      const rootReadStates: Array<{
        readonly operation: string
        readonly state: boolean
      }> = []
      const rootResolverStates: boolean[] = []
      const auditService: AuditService = {
        ...baseAuditService,
        recordAuditEventEffect: (input) =>
          Effect.sync(() => {
            auditStates.push(insideRunner)
            if (traceCitation) {
              citationTrace.push("transaction:audit")
            }
          }).pipe(Effect.flatMap(() => baseAuditService.recordAuditEventEffect(input))),
      }
      const rootRepository: MemoryChatRepository = {
        ...store,
        attachChatMessageResourceEffect: (input) =>
          Effect.sync(() => {
            attachmentTrace.push(`root:write-attachment:${insideRunner ? "inside" : "outside"}`)
          }).pipe(Effect.flatMap(() => store.attachChatMessageResourceEffect(input))),
        getChatEffect: (input) =>
          Effect.sync(() => {
            if (traceAttachment) {
              attachmentTrace.push("root:read-chat:outside")
            }
            if (traceCitation) {
              citationTrace.push("root:read-chat")
            }
          }).pipe(
            Effect.flatMap(() =>
              observeState(
                rootReadStates,
                "getChat",
                () => insideRunner,
                () => store.getChatEffect(input)
              )
            )
          ),
        getChatMessageEffect: (input) =>
          Effect.sync(() => {
            if (traceAttachment) {
              attachmentTrace.push("root:read-message:outside")
            }
            if (traceCitation) {
              citationTrace.push("root:read-message")
            }
          }).pipe(
            Effect.flatMap(() =>
              observeState(
                rootReadStates,
                "getChatMessage",
                () => insideRunner,
                () => store.getChatMessageEffect(input)
              )
            )
          ),
        getChatTranscriptEffect: (input) =>
          observeState(
            rootReadStates,
            "getChatTranscript",
            () => insideRunner,
            () => store.getChatTranscriptEffect(input)
          ),
      }
      const transactionRepository: MemoryChatRepository = {
        ...store,
        createChatEffect: (input) =>
          observeState(
            lifecycleWriteStates,
            "createChat",
            () => insideRunner,
            () => store.createChatEffect(input)
          ),
        getChatEffect: (input) =>
          Effect.sync(() => {
            if (traceCitation) {
              citationTrace.push("transaction:read-chat")
            }
          }).pipe(
            Effect.flatMap(() =>
              observeState(
                lifecycleReadStates,
                "getChat",
                () => insideRunner,
                () => store.getChatEffect(input)
              )
            )
          ),
        getChatMessageEffect: (input) =>
          Effect.sync(() => {
            if (traceCitation) {
              citationTrace.push("transaction:read-message")
            }
          }).pipe(
            Effect.flatMap(() =>
              observeState(
                lifecycleReadStates,
                "getChatMessage",
                () => insideRunner,
                () => store.getChatMessageEffect(input)
              )
            )
          ),
        postChatMessageEffect: (input) =>
          observeState(
            lifecycleWriteStates,
            "postChatMessage",
            () => insideRunner,
            () => store.postChatMessageEffect(input)
          ),
        recordChatMessageCitationEffect: (input) =>
          Effect.sync(() => {
            if (traceCitation) {
              citationTrace.push("transaction:write-citation")
            }
          }).pipe(
            Effect.flatMap(() =>
              observeState(
                lifecycleWriteStates,
                "recordChatMessageCitation",
                () => insideRunner,
                () => store.recordChatMessageCitationEffect(input)
              )
            )
          ),
      }
      const getRepository: ChatRepositoryResolver = () => {
        rootResolverStates.push(insideRunner)

        return rootRepository
      }
      const runLifecycleTransactionEffect: RunChatLifecycleTransactionEffect = (run) =>
        Effect.sync(() => {
          if (traceCitation) {
            citationTrace.push("transaction:enter")
          }
          insideRunner = true
          runnerCallCount += 1
        }).pipe(
          Effect.flatMap(() =>
            run({
              auditService,
              repository: transactionRepository,
            })
          ),
          Effect.ensuring(
            Effect.sync(() => {
              insideRunner = false
              if (traceCitation) {
                citationTrace.push("transaction:exit")
              }
            })
          )
        )
      const executionLinks: ChatExecutionLinkValidator = {
        validateEffect: () =>
          Effect.sync(() => {
            executionLinkStates.push(insideRunner)
          }),
      }
      const linkedResources: ChatLinkedResourceValidator = {
        validateAttachmentEffect: () =>
          Effect.sync(() => {
            attachmentTrace.push(`owner:validate-attachment:${insideRunner ? "inside" : "outside"}`)
          }),
        validateCitationEffect: () =>
          Effect.sync(() => {
            linkedResourceStates.push(insideRunner)
            if (traceCitation) {
              citationTrace.push("owner:validate-citation")
            }
          }),
      }
      const persistenceMode: ChatPersistenceMode = "custom-transaction"
      const service = createChatService({
        createAttachmentId: () => "chatatt_custom_transaction",
        createChatId: () => "chat_custom_transaction",
        createCitationId: () => "chatcite_custom_transaction",
        createMessageId: () => "chatmsg_custom_transaction",
        executionLinks,
        getRepository,
        linkedResources,
        now: () => chatTestDate,
        persistenceMode,
        runLifecycleTransactionEffect,
      })
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Custom transaction boundaries",
      })
      const message = yield* service.postChatMessageEffect(context, {
        agentRunId: "agrun_custom_transaction",
        chatId: chat.id,
        parts: [{ text: "Cite this response.", type: "text" }],
        role: "assistant",
        source: "agent",
      })
      traceCitation = true
      const citation = yield* service.recordChatMessageCitationEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        partIndex: 0,
        resourceId: "source_custom_transaction",
        resourceType: "opaque_source",
      })
      const citationTraceSnapshot = [...citationTrace]
      traceCitation = false
      traceAttachment = true
      const attachment = yield* service.attachChatMessageResourceEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        resourceId: "attachment_custom_transaction",
        resourceType: "opaque_source",
      })
      traceAttachment = false
      const transcript = yield* service.getChatTranscriptEffect(context, {
        chatId: chat.id,
      })
      const auditEvents = yield* baseAuditService.listAuditEventsEffect({
        organizationId: context.organizationId,
      })

      assert.strictEqual(runnerCallCount, 3)
      assert.deepStrictEqual(
        lifecycleWriteStates.map(({ operation }) => operation),
        ["createChat", "postChatMessage", "recordChatMessageCitation"]
      )
      assert.isTrue(lifecycleWriteStates.every(({ state }) => state))
      assert.isTrue(lifecycleReadStates.length > 0)
      assert.isTrue(lifecycleReadStates.every(({ state }) => state))
      assert.deepStrictEqual(auditStates, [true, true, true])
      assert.isTrue(rootResolverStates.length > 0)
      assert.isTrue(rootResolverStates.every((state) => state === false))
      assert.isTrue(rootReadStates.length > 0)
      assert.isTrue(rootReadStates.every(({ state }) => state === false))
      assert.deepStrictEqual(executionLinkStates, [false])
      assert.deepStrictEqual(linkedResourceStates, [false])
      assert.deepStrictEqual(citationTraceSnapshot, [
        "root:read-chat",
        "root:read-message",
        "owner:validate-citation",
        "transaction:enter",
        "transaction:read-chat",
        "transaction:read-message",
        "transaction:write-citation",
        "transaction:audit",
        "transaction:exit",
      ])
      assert.deepStrictEqual(attachmentTrace, [
        "root:read-chat:outside",
        "root:read-message:outside",
        "owner:validate-attachment:outside",
        "root:write-attachment:outside",
      ])
      assert.strictEqual(transcript.chat.id, chat.id)
      assert.deepStrictEqual(
        transcript.messages.map((record) => record.id),
        [message.id]
      )
      assert.deepStrictEqual(
        transcript.citations.map((record) => record.id),
        [citation.id]
      )
      assert.deepStrictEqual(
        transcript.attachments.map((record) => record.id),
        [attachment.id]
      )
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action).sort(),
        [
          chatAuditActions.chatCreated,
          chatAuditActions.messageCitationRecorded,
          chatAuditActions.messagePosted,
        ].sort()
      )
    })
  )

  it.effect(
    "rolls back staged Chat and Audit state when required Audit fails in a custom runner",
    () =>
      Effect.gen(function* () {
        const context = createTestContext()
        const committedChatRepository = createMemoryChatRepository({
          now: () => chatTestDate,
        })
        const committedAuditRepository = createMemoryAuditEventRepository({
          now: () => chatTestDate,
        })
        const committedAuditService = createAuditService({
          getRepository: () => committedAuditRepository,
          now: () => chatTestDate,
        })
        let runnerCallCount = 0
        let stagedAuditCountAtRollback = 0
        let stagedChatCountAtRollback = 0
        const runLifecycleTransactionEffect: RunChatLifecycleTransactionEffect = (run) =>
          Effect.gen(function* () {
            runnerCallCount += 1

            const committedAuditEvents = yield* committedAuditService
              .listAuditEventsEffect({
                organizationId: context.organizationId,
              })
              .pipe(Effect.orDie)
            const stagedChatRepository = createMemoryChatRepository({
              chats: committedChatRepository.listChats(),
              now: () => chatTestDate,
            })
            const stagedAuditRepository = createMemoryAuditEventRepository({
              now: () => chatTestDate,
              records: committedAuditEvents,
            })
            const baseStagedAuditService = createAuditService({
              createId: () => "audit_chat_custom_rollback",
              getRepository: () => stagedAuditRepository,
              now: () => chatTestDate,
            })
            const stagedAuditInputs: Array<Parameters<AuditService["recordAuditEventEffect"]>[0]> =
              []
            const stagedAuditService: AuditService = {
              ...baseStagedAuditService,
              recordAuditEventEffect: (input) =>
                Effect.sync(() => {
                  stagedAuditInputs.push(input)
                }).pipe(
                  Effect.flatMap(() => baseStagedAuditService.recordAuditEventEffect(input)),
                  Effect.flatMap(() =>
                    Effect.fail(
                      new AuditRepositoryError({
                        cause: new Error("Required Audit failed after staging."),
                        operation: "recordStagedChatAudit",
                      })
                    )
                  )
                ),
            }

            return yield* run({
              auditService: stagedAuditService,
              repository: stagedChatRepository,
            }).pipe(
              Effect.matchEffect({
                onFailure: (error) =>
                  Effect.gen(function* () {
                    stagedChatCountAtRollback = stagedChatRepository.listChats().length
                    stagedAuditCountAtRollback = (yield* baseStagedAuditService
                      .listAuditEventsEffect({
                        organizationId: context.organizationId,
                      })
                      .pipe(Effect.orDie)).length

                    return yield* Effect.fail(error)
                  }),
                onSuccess: (result) =>
                  Effect.gen(function* () {
                    yield* Effect.forEach(stagedChatRepository.listChats(), (record) =>
                      committedChatRepository.createChatEffect(record)
                    )
                    yield* Effect.forEach(stagedAuditInputs, (input) =>
                      committedAuditService.recordAuditEventEffect(input).pipe(Effect.orDie)
                    )

                    return result
                  }),
              })
            )
          })
        const service = createChatService({
          createChatId: () => "chat_custom_rollback",
          getRepository: () => committedChatRepository,
          now: () => chatTestDate,
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        })
        const error = yield* Effect.flip(
          service.createChatEffect(context, {
            ownerUserId: "user_1",
            title: "Custom transaction rollback",
          })
        )
        const committedAuditEvents = yield* committedAuditService.listAuditEventsEffect({
          organizationId: context.organizationId,
        })

        assert.instanceOf(error, ChatAuditRecordError)
        assert.strictEqual(runnerCallCount, 1)
        assert.strictEqual(stagedChatCountAtRollback, 1)
        assert.strictEqual(stagedAuditCountAtRollback, 1)
        assert.deepStrictEqual(committedChatRepository.listChats(), [])
        assert.deepStrictEqual(committedAuditEvents, [])
      })
  )

  it.effect("retains the Chat row when required Audit fails in direct mode", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository({
        now: () => chatTestDate,
      })
      const service = createChatService({
        audit: createAuditService({
          getRepository: () => Promise.reject(new Error("Required Audit is unavailable.")),
        }),
        createChatId: () => "chat_direct_audit_failure",
        getRepository: () => repository,
        now: () => chatTestDate,
        persistenceMode: "direct",
      })
      const error = yield* Effect.flip(
        service.createChatEffect(createTestContext(), {
          ownerUserId: "user_1",
          title: "Direct persistence is intentionally non-atomic",
        })
      )

      assert.instanceOf(error, ChatAuditRecordError)
      assert.strictEqual(repository.listChats().length, 1)
      assert.strictEqual(repository.listChats()[0]?.id, "chat_direct_audit_failure")
      assert.strictEqual(repository.listChats()[0]?.status, "active")
    })
  )

  it("rejects invalid untyped persistence combinations at construction", () => {
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
    })
    const repository = createMemoryChatRepository()
    const getRepository: ChatRepositoryResolver = () => repository
    const runLifecycleTransactionEffect: RunChatLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })

    assert.throws(
      () =>
        // @ts-expect-error Repository injection must not implicitly select direct persistence.
        createChatService({
          getRepository,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        // @ts-expect-error Audit injection must not implicitly select direct persistence.
        createChatService({
          audit: auditService,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        createChatService({
          getRepository,
          // @ts-expect-error Database persistence rejects repository overrides.
          persistenceMode: "database",
        }),
      /does not accept audit, repository, or lifecycle transaction runner overrides/
    )
    assert.throws(
      () =>
        createChatService({
          audit: auditService,
          // @ts-expect-error Database persistence rejects Audit overrides.
          persistenceMode: "database",
        }),
      /does not accept audit, repository, or lifecycle transaction runner overrides/
    )
    assert.throws(
      () =>
        createChatService({
          persistenceMode: "database",
          // @ts-expect-error Database persistence rejects lifecycle transaction runners.
          runLifecycleTransactionEffect,
        }),
      /does not accept audit, repository, or lifecycle transaction runner overrides/
    )
    assert.throws(
      () =>
        createChatService({
          persistenceMode: "direct",
          // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
          runLifecycleTransactionEffect,
        }),
      /Select custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        createChatService({
          // @ts-expect-error Direct persistence requires a repository resolver function.
          getRepository: "not-a-function",
          persistenceMode: "direct",
        }),
      /getRepository must be a repository resolver function/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom-transaction persistence requires a lifecycle runner.
        createChatService({
          getRepository,
          persistenceMode: "custom-transaction",
        }),
      /requires runLifecycleTransactionEffect/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom-transaction persistence requires a root repository resolver.
        createChatService({
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        }),
      /requires getRepository for root reads and unaudited attachment persistence/
    )
    assert.throws(
      () =>
        createChatService({
          audit: auditService,
          getRepository,
          // @ts-expect-error Custom-transaction persistence rejects Audit overrides.
          persistenceMode: "custom-transaction",
          // @ts-expect-error Custom-transaction persistence rejects Audit overrides.
          runLifecycleTransactionEffect,
        }),
      /runner must provide its transaction-scoped audit service/
    )
    assert.throws(
      () =>
        createChatService({
          // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
          persistenceMode: "unsupported",
        }),
      /Unsupported Chat persistence mode/
    )
  })
})

function observeState<A, E>(
  states: Array<{ readonly operation: string; readonly state: boolean }>,
  operation: string,
  readState: () => boolean,
  run: () => Effect.Effect<A, E>
): Effect.Effect<A, E> {
  return Effect.sync(() => {
    states.push({
      operation,
      state: readState(),
    })
  }).pipe(Effect.flatMap(run))
}

function createTestContext(): ChatOrganizationContext {
  const organizationId = "org_chat_persistence"
  const actor = {
    id: "user_1",
    type: "user",
  } satisfies ChatActor

  return {
    actor,
    authorization: createTestAuthorization(actor, organizationId),
    organizationId,
  }
}

function createTestAuthorization(
  actor: ChatActor,
  organizationId: string
): ChatAccessAuthorizationInput {
  return {
    actor: {
      organizationId,
      type: "user",
      userId: actor.id ?? "user_1",
    },
    permissionGrants: [
      { permissions: ["create", "read", "update"], resource: "chat" },
      { permissions: ["create", "read"], resource: "chat_message" },
      { permissions: ["create"], resource: "chat_message_attachment" },
      { permissions: ["create"], resource: "chat_message_citation" },
    ],
  }
}

function createSequenceId(prefix: string): () => string {
  let index = 0

  return () => {
    index += 1

    return `${prefix}_${index}`
  }
}
