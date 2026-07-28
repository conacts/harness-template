import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createDocumentsService } from "@repo/documents"
import {
  buildCreateDocumentChunkRecordInput,
  buildCreateDocumentRecordInput,
  buildCreateDocumentSourceSpanRecordInput,
  buildCreateDocumentVersionRecordInput,
  createMemoryDocumentsRepository,
} from "@repo/documents/testing"
import { createEvidenceService } from "@repo/evidence"
import {
  buildEvidenceCitationRecord,
  buildEvidenceClaimRecord,
  createMemoryEvidenceRepository,
} from "@repo/evidence/testing"
import { createOwnerPackageChatLinkedResourceValidator } from "@repo/chat/owner-validation"

import { chatAuditActions } from "./audit/index.js"
import {
  ChatAuditRecordError,
  ChatInputError,
  ChatLinkedResourceNotFoundError,
  ChatNotFoundError,
} from "./errors.js"
import type { ChatAccessAuthorizationInput } from "./access.js"
import type { ChatActor } from "./chat.js"
import {
  createChatService,
  type ChatLinkedResourceValidator,
  type ChatOrganizationContext,
} from "./service/index.js"
import { chatTestDate, createMemoryChatRepository } from "./testing/index.js"

describe("createChatService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createChatService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/chat",
      })
    })
  )

  it.effect("creates chats, posts immutable messages, and records audit events", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "organization",
      })
      const parts = [{ text: "Summarize this evidence.", type: "text" }]
      const message = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts,
        role: "user",
        source: "human",
      })

      const firstPart = parts[0]

      assert.ok(firstPart)
      firstPart.text = "Mutated after commit."

      const transcript = yield* service.getChatTranscriptEffect(context, {
        chatId: chat.id,
      })
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.strictEqual(message.id, "chatmsg_test_1")
      assert.deepStrictEqual(transcript.messages[0]?.parts, [
        { text: "Summarize this evidence.", type: "text" },
      ])
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action).sort(),
        [chatAuditActions.chatCreated, chatAuditActions.messagePosted].sort()
      )
    })
  )

  it.effect("records the package-local chat lifecycle audit actions", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      yield* service.addChatParticipantEffect(context, {
        chatId: chat.id,
        participantType: "user",
        userId: "user_1",
      })
      const assistantMessage = yield* service.postChatMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      yield* service.recordChatMessageCitationEffect(context, {
        chatId: chat.id,
        chatMessageId: assistantMessage.id,
        partIndex: 0,
        resourceId: "doc_1",
        resourceType: "document",
      })
      const completedStream = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      yield* service.completeChatStreamEffect(context, {
        chatId: chat.id,
        responseMessageId: assistantMessage.id,
        streamId: completedStream.id,
      })
      const failedStream = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      yield* service.failChatStreamEffect(context, {
        chatId: chat.id,
        errorMessage: "Provider failed.",
        streamId: failedStream.id,
      })
      const canceledStream = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      yield* service.cancelChatStreamEffect(context, {
        chatId: chat.id,
        streamId: canceledStream.id,
      })
      yield* service.archiveChatEffect(context, {
        chatId: chat.id,
      })

      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 20,
        organizationId: context.organizationId,
      })
      const uniqueActions = [...new Set(auditEvents.map((event) => event.action))].sort()

      assert.deepStrictEqual(
        uniqueActions,
        [
          chatAuditActions.chatArchived,
          chatAuditActions.chatCreated,
          chatAuditActions.messageCitationRecorded,
          chatAuditActions.messagePosted,
          chatAuditActions.participantAdded,
          chatAuditActions.streamCanceled,
          chatAuditActions.streamCompleted,
          chatAuditActions.streamFailed,
          chatAuditActions.streamStarted,
        ].sort()
      )
    })
  )

  it.effect("rejects invalid message parts and AI messages without generation IDs", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const partsError = yield* Effect.flip(
        service.postChatMessageEffect(context, {
          chatId: chat.id,
          parts: [],
          role: "user",
          source: "human",
        })
      )
      const aiGenerationError = yield* Effect.flip(
        service.postChatMessageEffect(context, {
          chatId: chat.id,
          parts: [{ text: "Generated answer.", type: "text" }],
          role: "assistant",
          source: "ai",
        })
      )

      assert.ok(partsError instanceof ChatInputError)
      assert.strictEqual(partsError.field, "parts")
      assert.ok(aiGenerationError instanceof ChatInputError)
      assert.strictEqual(aiGenerationError.field, "aiGenerationId")
    })
  )

  it.effect("verifies child writes against the organization-scoped parent chat", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const chat = yield* service.createChatEffect(createTestContext(), {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postChatMessageEffect(createTestContext(), {
        chatId: chat.id,
        parts: [{ text: "Tenant-scoped write.", type: "text" }],
        role: "user",
        source: "human",
      })
      const messageError = yield* Effect.flip(
        service.postChatMessageEffect(createTestContext({ organizationId: "org_2" }), {
          chatId: chat.id,
          parts: [{ text: "Cross-tenant write.", type: "text" }],
          role: "user",
          source: "human",
        })
      )
      const attachmentError = yield* Effect.flip(
        service.attachChatMessageResourceEffect(createTestContext({ organizationId: "org_2" }), {
          chatId: chat.id,
          chatMessageId: message.id,
          resourceId: "doc_1",
          resourceType: "document",
        })
      )

      assert.ok(messageError instanceof ChatNotFoundError)
      assert.strictEqual(messageError.resourceType, "chat")
      assert.ok(attachmentError instanceof ChatNotFoundError)
      assert.strictEqual(attachmentError.resourceType, "chat")
    })
  )

  it.effect("validates chat document attachments and citation sources through documents", () =>
    Effect.gen(function* () {
      const { documents, service } = createTestChatServiceWithOwnerResources()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts: [{ text: "Review this document.", type: "text" }],
        role: "user",
        source: "human",
      })
      yield* documents.createDocumentEffect(
        buildCreateDocumentRecordInput({
          id: "doc_1",
          organizationId: context.organizationId,
        })
      )
      yield* documents.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: "doc_1",
          id: "docver_1",
          organizationId: context.organizationId,
        })
      )
      yield* documents.createDocumentParseRunEffect({
        documentId: "doc_1",
        documentVersionId: "docver_1",
        id: "docparse_1",
        organizationId: context.organizationId,
        parserType: "plain_text",
      })
      yield* documents.createDocumentChunkEffect(
        buildCreateDocumentChunkRecordInput({
          documentId: "doc_1",
          documentParseRunId: "docparse_1",
          documentVersionId: "docver_1",
          id: "docchunk_1",
          organizationId: context.organizationId,
        })
      )
      yield* documents.createDocumentSourceSpanEffect(
        buildCreateDocumentSourceSpanRecordInput({
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          id: "docspan_1",
          organizationId: context.organizationId,
        })
      )

      const attachment = yield* service.attachChatMessageResourceEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        resourceId: "doc_1",
        resourceType: "document",
      })
      const chunkAttachment = yield* service.attachChatMessageResourceEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        resourceId: "docchunk_1",
        resourceType: "document_chunk",
      })
      const citation = yield* service.recordChatMessageCitationEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_1",
        resourceId: "doc_1",
        resourceType: "document",
      })
      const crossOrganizationError = yield* Effect.flip(
        service.attachChatMessageResourceEffect(context, {
          chatId: chat.id,
          chatMessageId: message.id,
          resourceId: "doc_other_org",
          resourceType: "document",
        })
      )

      assert.strictEqual(attachment.resourceId, "doc_1")
      assert.strictEqual(chunkAttachment.resourceType, "document_chunk")
      assert.strictEqual(citation.documentChunkId, "docchunk_1")
      assert.ok(crossOrganizationError instanceof ChatLinkedResourceNotFoundError)
      assert.strictEqual(crossOrganizationError.resourceType, "document")
    })
  )

  it.effect("binds evidence resources to the chat's exact optional workspace", () =>
    Effect.gen(function* () {
      const { auditRepository, repository, service } = createTestChatServiceWithOwnerResources({
        evidence: createEvidenceService({
          getRepository: () =>
            createMemoryEvidenceRepository({
              citations: [
                buildEvidenceCitationRecord({
                  evidenceClaimId: "eclaim_workspace_1",
                  id: "ecite_workspace_1",
                  organizationId: "org_1",
                  workspaceId: "workspace_1",
                }),
                buildEvidenceCitationRecord({
                  evidenceClaimId: "eclaim_workspace_2",
                  id: "ecite_sibling",
                  organizationId: "org_1",
                  workspaceId: "workspace_2",
                }),
                buildEvidenceCitationRecord({
                  evidenceClaimId: "eclaim_organization",
                  id: "ecite_organization",
                  organizationId: "org_1",
                  workspaceId: null,
                }),
              ],
              claims: [
                buildEvidenceClaimRecord({
                  id: "eclaim_workspace_1",
                  organizationId: "org_1",
                  workspaceId: "workspace_1",
                }),
                buildEvidenceClaimRecord({
                  id: "eclaim_workspace_2",
                  organizationId: "org_1",
                  workspaceId: "workspace_2",
                }),
                buildEvidenceClaimRecord({
                  id: "eclaim_organization",
                  organizationId: "org_1",
                  workspaceId: null,
                }),
              ],
              workspaceLinks: [
                { id: "workspace_1", organizationId: "org_1" },
                { id: "workspace_2", organizationId: "org_1" },
              ],
            }),
          persistenceMode: "direct",
        }),
      })
      const context = createTestContext({
        authorization: createTestAuthorization({ id: "user_1", type: "user" }, "org_1", {
          extraGrants: [
            { permissions: ["read"], resource: "evidence_claim" },
            { permissions: ["read"], resource: "evidence_citation" },
          ],
        }),
        workspaceId: "workspace_1",
      })
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
        workspaceId: "workspace_1",
      })
      const message = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts: [{ text: "Review this evidence.", type: "text" }],
        role: "user",
        source: "human",
        workspaceId: "workspace_1",
      })

      const sameWorkspaceClaim = yield* service.attachChatMessageResourceEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        resourceId: "eclaim_workspace_1",
        resourceType: "evidence_claim",
        workspaceId: "workspace_1",
      })
      const sameWorkspaceCitation = yield* service.recordChatMessageCitationEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        resourceId: "ecite_workspace_1",
        resourceType: "evidence_citation",
        workspaceId: "workspace_1",
      })
      const claimError = yield* Effect.flip(
        service.attachChatMessageResourceEffect(context, {
          chatId: chat.id,
          chatMessageId: message.id,
          resourceId: "eclaim_workspace_2",
          resourceType: "evidence_claim",
          workspaceId: "workspace_1",
        })
      )
      const citationError = yield* Effect.flip(
        service.recordChatMessageCitationEffect(context, {
          chatId: chat.id,
          chatMessageId: message.id,
          resourceId: "ecite_sibling",
          resourceType: "evidence_citation",
          workspaceId: "workspace_1",
        })
      )
      const organizationEvidenceError = yield* Effect.flip(
        service.attachChatMessageResourceEffect(context, {
          chatId: chat.id,
          chatMessageId: message.id,
          resourceId: "eclaim_organization",
          resourceType: "evidence_claim",
          workspaceId: "workspace_1",
        })
      )
      const organizationContext = createTestContext({
        authorization: context.authorization,
        workspaceId: null,
      })
      const organizationChat = yield* service.createChatEffect(organizationContext, {
        ownerUserId: "user_1",
        title: "Organization evidence review",
      })
      const organizationMessage = yield* service.postChatMessageEffect(organizationContext, {
        chatId: organizationChat.id,
        parts: [{ text: "Review organization evidence.", type: "text" }],
        role: "user",
        source: "human",
      })
      const organizationClaim = yield* service.attachChatMessageResourceEffect(
        organizationContext,
        {
          chatId: organizationChat.id,
          chatMessageId: organizationMessage.id,
          resourceId: "eclaim_organization",
          resourceType: "evidence_claim",
        }
      )
      const organizationCitation = yield* service.recordChatMessageCitationEffect(
        organizationContext,
        {
          chatId: organizationChat.id,
          chatMessageId: organizationMessage.id,
          resourceId: "ecite_organization",
          resourceType: "evidence_citation",
        }
      )
      const workspaceEvidenceError = yield* Effect.flip(
        service.recordChatMessageCitationEffect(organizationContext, {
          chatId: organizationChat.id,
          chatMessageId: organizationMessage.id,
          resourceId: "ecite_workspace_1",
          resourceType: "evidence_citation",
        })
      )
      const workspaceAttachments = yield* repository.listChatMessageAttachmentsEffect({
        chatId: chat.id,
        organizationId: "org_1",
      })
      const workspaceCitations = yield* repository.listChatMessageCitationsEffect({
        chatId: chat.id,
        organizationId: "org_1",
      })
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 20,
        organizationId: "org_1",
      })

      assert.strictEqual(sameWorkspaceClaim.resourceId, "eclaim_workspace_1")
      assert.strictEqual(sameWorkspaceCitation.resourceId, "ecite_workspace_1")
      assert.strictEqual(organizationClaim.resourceId, "eclaim_organization")
      assert.strictEqual(organizationCitation.resourceId, "ecite_organization")
      assert.ok(claimError instanceof ChatLinkedResourceNotFoundError)
      assert.strictEqual(claimError.resourceType, "evidence_claim")
      assert.ok(citationError instanceof ChatLinkedResourceNotFoundError)
      assert.strictEqual(citationError.resourceType, "evidence_citation")
      assert.ok(organizationEvidenceError instanceof ChatLinkedResourceNotFoundError)
      assert.ok(workspaceEvidenceError instanceof ChatLinkedResourceNotFoundError)
      assert.deepStrictEqual(
        workspaceAttachments.map((attachment) => attachment.resourceId),
        ["eclaim_workspace_1"]
      )
      assert.deepStrictEqual(
        workspaceCitations.map((citation) => citation.resourceId),
        ["ecite_workspace_1"]
      )
      assert.strictEqual(
        auditEvents.filter((event) => event.action === chatAuditActions.messageCitationRecorded)
          .length,
        2
      )
    })
  )

  it.effect("requires chat action permissions before durable work", () =>
    Effect.gen(function* () {
      const organizationOnlyContext = createTestContext({
        authorization: {
          actor: {
            organizationId: "org_1",
            type: "user",
            userId: "user_1",
          },
          permissionGrants: [{ permissions: ["read", "write"], resource: "organization" }],
        },
      })
      const { repository, service } = createTestChatService()

      yield* expectChatError(
        service.listChatsEffect(organizationOnlyContext, {}),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.getChatEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.getChatTranscriptEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.createChatEffect(organizationOnlyContext, {
          ownerUserId: "user_1",
          title: "Evidence review",
          visibility: "organization",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.archiveChatEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.addChatParticipantEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          participantType: "user",
          userId: "user_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.postChatMessageEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          parts: [{ text: "Denied before write.", type: "text" }],
          role: "user",
          source: "human",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.attachChatMessageResourceEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          chatMessageId: "chatmsg_test_1",
          resourceId: "doc_1",
          resourceType: "document",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.recordChatMessageCitationEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          chatMessageId: "chatmsg_test_1",
          resourceId: "doc_1",
          resourceType: "document",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.startChatStreamEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.completeChatStreamEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          responseMessageId: "chatmsg_test_1",
          streamId: "chatstream_test_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.failChatStreamEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          errorMessage: "Denied before write.",
          streamId: "chatstream_test_1",
        }),
        "AccessDeniedError"
      )
      yield* expectChatError(
        service.cancelChatStreamEffect(organizationOnlyContext, {
          chatId: "chat_test_1",
          streamId: "chatstream_test_1",
        }),
        "AccessDeniedError"
      )

      assert.deepStrictEqual(repository.listChats(), [])
      assert.deepStrictEqual(repository.listAttachments(), [])
      assert.deepStrictEqual(repository.listCitations(), [])
      assert.deepStrictEqual(repository.listMessages(), [])
      assert.deepStrictEqual(repository.listParticipants(), [])
      assert.deepStrictEqual(repository.listStreams(), [])
    })
  )

  it.effect("fails loudly when audit recording fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const service = createChatService({
        audit: createAuditService({
          getRepository: () => Promise.reject(new Error("audit unavailable")),
        }),
        createChatId: () => "chat_test_1",
        getRepository: () => repository,
        now: () => chatTestDate,
        persistenceMode: "direct",
      })
      const error = yield* Effect.flip(
        service.createChatEffect(createTestContext(), {
          ownerUserId: "user_1",
          title: "Evidence review",
        })
      )

      assert.ok(error instanceof ChatAuditRecordError)
    })
  )
})

function createTestChatService() {
  const repository = createMemoryChatRepository()
  const auditRepository = createMemoryAuditEventRepository({
    now: () => chatTestDate,
  })
  const audit = createAuditService({
    createId: createSequenceId("audit_chat_test"),
    getRepository: () => auditRepository,
    now: () => chatTestDate,
  })
  const service = createChatService({
    audit,
    createAttachmentId: createSequenceId("chatatt_test"),
    createCitationId: createSequenceId("chatcite_test"),
    createChatId: createSequenceId("chat_test"),
    createMessageId: createSequenceId("chatmsg_test"),
    createParticipantId: createSequenceId("chatpart_test"),
    createStreamId: createSequenceId("chatstream_test"),
    executionLinks: {
      validateEffect: () => Effect.void,
    },
    getRepository: () => repository,
    linkedResources: createAllowAllLinkedResourceValidator(),
    now: () => chatTestDate,
    persistenceMode: "direct",
  })

  return {
    auditRepository,
    repository,
    service,
  }
}

function createTestChatServiceWithOwnerResources(
  overrides: {
    readonly evidence?: ReturnType<typeof createEvidenceService>
  } = {}
) {
  const documents = createMemoryDocumentsRepository()
  const documentsService = createDocumentsService({
    persistenceMode: "direct",
    getRepository: () => documents,
    now: () => chatTestDate,
  })
  const evidence =
    overrides.evidence ??
    createEvidenceService({
      getRepository: () => createMemoryEvidenceRepository(),
      now: () => chatTestDate,
      persistenceMode: "direct",
    })
  const { auditRepository, repository } = createTestChatService()
  const guardedService = createChatService({
    audit: createAuditService({
      createId: createSequenceId("audit_chat_test"),
      getRepository: () => auditRepository,
      now: () => chatTestDate,
    }),
    createAttachmentId: createSequenceId("chatatt_test"),
    createCitationId: createSequenceId("chatcite_test"),
    createChatId: createSequenceId("chat_test"),
    createMessageId: createSequenceId("chatmsg_test"),
    createParticipantId: createSequenceId("chatpart_test"),
    createStreamId: createSequenceId("chatstream_test"),
    getRepository: () => repository,
    linkedResources: createOwnerPackageChatLinkedResourceValidator({
      documents: documentsService,
      evidence,
    }),
    now: () => chatTestDate,
    persistenceMode: "direct",
  })

  return {
    auditRepository,
    documents,
    repository,
    service: guardedService,
  }
}

function createAllowAllLinkedResourceValidator(): ChatLinkedResourceValidator {
  return {
    validateAttachmentEffect: () => Effect.void,
    validateCitationEffect: () => Effect.void,
  }
}

function expectChatError<T>(
  effect: Effect.Effect<T, { readonly _tag: string }>,
  tag: string
): Effect.Effect<void, T> {
  return Effect.gen(function* () {
    const error = yield* Effect.flip(effect)

    assert.strictEqual(error._tag, tag)
  })
}

function createTestContext(
  overrides: Partial<ChatOrganizationContext> = {}
): ChatOrganizationContext {
  const organizationId = overrides.organizationId ?? "org_1"
  const actor = overrides.actor ?? {
    id: "user_1",
    type: "user",
  }

  return {
    actor,
    authorization: createTestAuthorization(actor, organizationId),
    organizationId,
    ...overrides,
  }
}

function createTestAuthorization(
  actor: ChatActor,
  organizationId: string,
  options: {
    readonly extraGrants?: NonNullable<ChatAccessAuthorizationInput["permissionGrants"]>
    readonly workspaceId?: string | null
  } = {}
): ChatAccessAuthorizationInput {
  return {
    actor: {
      organizationId,
      type: "user",
      userId: actor.id ?? "user_1",
      workspaceId: options.workspaceId ?? null,
    },
    permissionGrants: [...createTestPermissionGrants(), ...(options.extraGrants ?? [])],
  }
}

function createTestPermissionGrants() {
  return [
    { permissions: ["create", "read", "update"], resource: "chat" },
    { permissions: ["create"], resource: "chat_message" },
    { permissions: ["read"], resource: "chat_message" },
    { permissions: ["create"], resource: "chat_message_attachment" },
    { permissions: ["create"], resource: "chat_message_citation" },
    { permissions: ["create"], resource: "chat_participant" },
    { permissions: ["create", "update"], resource: "chat_stream" },
  ]
}

function createSequenceId(prefix: string): () => string {
  let index = 0

  return () => {
    index += 1

    return `${prefix}_${index}`
  }
}
