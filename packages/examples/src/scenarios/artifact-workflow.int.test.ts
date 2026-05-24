import { createHash } from "node:crypto"

import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { agentAuditActions, createAgentsService } from "@repo/agents"
import type { AgentOrganizationContext, AgentRunRecord } from "@repo/agents"
import { createChatService } from "@repo/chat"
import type { ChatOrganizationContext, ChatRecord } from "@repo/chat"
import { member, organization, user } from "@repo/db/schema"
import {
  buildMember,
  buildOrganization,
  buildUser,
  cleanupTestDatabaseResources,
  type MemberInsert,
  type OrganizationInsert,
  type UserInsert,
} from "@repo/db/testing"
import { createDocumentsService, documentAuditActions } from "@repo/documents"
import type { DocumentChunkRecord, DocumentRecord } from "@repo/documents"
import { createEvidenceService, evidenceAuditActions } from "@repo/evidence"
import type { EvidenceClaimRecord } from "@repo/evidence"
import {
  createExportsService,
  createMarkdownExportRenderer,
  createRegisteredMarkdownExportTool,
  exportAuditActions,
  exportToolSurfaceIds,
  exportToolSurfaceNames,
} from "@repo/exports"
import type { ExportArtifactRecord } from "@repo/exports"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import {
  createStorageService,
  StorageBlobNotFoundError,
  type StorageBlobBody,
  type StorageBlobService,
  type StorageObjectRecord,
  type StorageProviderTextResult,
  type StorageProviderUploadResult,
} from "@repo/storage"
import { createToolsService } from "@repo/tools"
import { createWorkspacesService, workspaceAuditActions } from "@repo/workspaces"
import type { WorkspaceRecord } from "@repo/workspaces"

import { createExampleResourceKey, createResolvedExample } from "../resolved-examples/index.js"
import type {
  ExampleCleanupHintInput,
  ExampleGraphInput,
  ExampleResourceReferenceInput,
  ResolvedExample,
} from "../resolved-examples/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []
const chatAuditActionValues = {
  chatCreated: "chat.created",
  messagePosted: "chat.message.posted",
  participantAdded: "chat.participant.added",
  streamCompleted: "chat.stream.completed",
  streamStarted: "chat.stream.started",
} as const

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
  })

  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("artifact workflow example DB composition", () => {
  it("materializes a coherent artifact-workflow graph through package services", async () => {
    const runId = crypto.randomUUID().replaceAll("-", "").slice(0, 10)
    const materialized = await Effect.runPromise(
      materializeArtifactWorkflowExampleEffect(runId).pipe(Effect.orDie)
    )
    const persisted = await Effect.runPromise(
      readMaterializedArtifactWorkflowEffect(materialized).pipe(Effect.orDie)
    )
    const auditActions = await listAuditActions(materialized.organization.id)

    expect(materialized.resolvedExample).toMatchObject({
      contractVersion: 1,
      kind: "resolved_example",
      name: "artifact-workflow",
    })
    expect(materialized.resolvedExample.graph.primaryResourceKey).toBe(
      createExampleResourceKey("workspace", materialized.workspace.id)
    )
    expect(materialized.resolvedExample.graph.documentIds).toEqual([materialized.document.id])
    expect(materialized.resolvedExample.graph.evidenceClaimIds).toEqual([
      materialized.evidenceClaim.id,
    ])
    expect(materialized.resolvedExample.graph.exportArtifactIds).toEqual([
      materialized.exportArtifact.id,
    ])
    expect(materialized.resolvedExample.graph.agentRunIds).toEqual([materialized.agentRun.id])
    expect(materialized.resolvedExample.graph.chatIds).toEqual([materialized.chat.id])

    expect(persisted.workspace.id).toBe(materialized.workspace.id)
    expect(persisted.document.id).toBe(materialized.document.id)
    expect(persisted.chunks).toHaveLength(materialized.documentChunks.length)
    expect(persisted.claimBundle.citationCount).toBe(1)
    expect(persisted.exportArtifact.status).toBe("completed")
    expect(persisted.exportStorageObject.status).toBe("available")
    expect(persisted.agentRun.status).toBe("completed")
    expect(persisted.chatTranscript.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ])
    expect(materialized.resolvedExample.graph.resourceKeys).toContain(
      createExampleResourceKey("export_artifact", materialized.exportArtifact.id)
    )
    expect(materialized.resolvedExample.graph.resourceKeys).toContain(
      createExampleResourceKey("storage_object", materialized.exportStorageObject.id)
    )
    expect(
      materialized.resolvedExample.metadata.cleanupHints.map((hint) => hint.resourceKey)
    ).toContain(createExampleResourceKey("organization", materialized.organization.id))
    expect(auditActions).toEqual(
      expect.arrayContaining([
        workspaceAuditActions.created,
        documentAuditActions.created,
        documentAuditActions.versionCreated,
        documentAuditActions.parseStarted,
        documentAuditActions.parseCompleted,
        evidenceAuditActions.claimCreated,
        evidenceAuditActions.citationAttached,
        evidenceAuditActions.supportStatusUpdated,
        exportAuditActions.created,
        exportAuditActions.completed,
        agentAuditActions.profileCreated,
        agentAuditActions.runStarted,
        agentAuditActions.toolInvoked,
        agentAuditActions.runStepRecorded,
        agentAuditActions.artifactRecorded,
        agentAuditActions.runCompleted,
        chatAuditActionValues.chatCreated,
        chatAuditActionValues.participantAdded,
        chatAuditActionValues.messagePosted,
        chatAuditActionValues.streamStarted,
        chatAuditActionValues.streamCompleted,
      ])
    )
  })
})

type MaterializedArtifactWorkflow = {
  readonly agentRun: AgentRunRecord
  readonly chat: ChatRecord
  readonly context: {
    readonly agent: AgentOrganizationContext
    readonly chat: ChatOrganizationContext
  }
  readonly document: DocumentRecord
  readonly documentChunks: readonly DocumentChunkRecord[]
  readonly evidenceClaim: EvidenceClaimRecord
  readonly exportArtifact: ExportArtifactRecord
  readonly exportStorageObject: StorageObjectRecord
  readonly member: MemberInsert
  readonly organization: OrganizationInsert
  readonly resolvedExample: ResolvedExample
  readonly sourceStorageObject: StorageObjectRecord
  readonly user: UserInsert
  readonly workspace: WorkspaceRecord
}

const materializeArtifactWorkflowExampleEffect = Effect.fn(
  "examples.int.materializeArtifactWorkflow"
)(function* (runId: string) {
  const organizationRecord = buildOrganization({
    id: `org_examples_int_${runId}`,
    name: "Acme Security Review",
    slug: `examples-int-${runId}`,
  })
  const userRecord = buildUser({
    email: `examples-int-${runId}@example.test`,
    id: `user_examples_int_${runId}`,
    name: "Acme Admin",
  })
  const memberRecord = buildMember({
    id: `member_examples_int_${runId}`,
    organizationId: organizationRecord.id,
    role: "admin",
    userId: userRecord.id,
  })

  yield* Effect.promise(() => seedAuthRecords(organizationRecord, userRecord, memberRecord))

  const actor = {
    id: userRecord.id,
    type: "user",
  } as const
  const auditContext = {
    correlationId: `corr_examples_int_${runId}`,
    requestId: `req_examples_int_${runId}`,
  }
  const workspaceActor = {
    actorId: userRecord.id,
    actorType: "user",
    configId: null,
    environment: "test",
    organizationId: organizationRecord.id,
  } as const
  const workspace = yield* createWorkspacesService().createWorkspaceEffect(workspaceActor, {
    name: "Security Questionnaire",
    organizationId: organizationRecord.id,
    slug: `security-questionnaire-${runId}`,
  })
  const storageBlobService = createMemoryStorageBlobService()
  const storageService = createStorageService({
    createId: createSequenceIdFactory(`obj_examples_int_${runId}`),
    getBlobService: () => storageBlobService,
  })
  const sourceText =
    "Customer data is encrypted at rest.\n\nAll production systems require quarterly access review."
  const sourceStorageObject = yield* reserveAndUploadTextEffect({
    body: sourceText,
    contentType: "text/plain",
    createdByUserId: userRecord.id,
    originalFilename: "security-policy.txt",
    organizationId: organizationRecord.id,
    purpose: "document",
    storageService,
  })
  const documentsService = createDocumentsService({
    createChunkId: createSequenceIdFactory(`docchunk_examples_int_${runId}`),
    createDocumentId: createSequenceIdFactory(`doc_examples_int_${runId}`),
    createParseRunId: createSequenceIdFactory(`docparse_examples_int_${runId}`),
    createSourceSpanId: createSequenceIdFactory(`docspan_examples_int_${runId}`),
    createVersionId: createSequenceIdFactory(`docver_examples_int_${runId}`),
    storage: storageService,
  })
  const documentRecord = yield* documentsService.createDocumentEffect({
    actor,
    context: auditContext,
    createdByUserId: userRecord.id,
    organizationId: organizationRecord.id,
    sourceType: "upload",
    title: "Security Policy",
  })
  const documentVersion = yield* documentsService.createUploadDocumentVersionEffect({
    actor,
    context: auditContext,
    documentId: documentRecord.id,
    organizationId: organizationRecord.id,
    storageObjectId: sourceStorageObject.id,
  })
  const parseResult = yield* documentsService.parseUploadedTextDocumentVersionEffect({
    actor,
    context: auditContext,
    documentVersionId: documentVersion.id,
    maxChunkCharacters: 2_000,
    organizationId: organizationRecord.id,
  })
  const documentChunk = yield* requireFirstEffect(
    parseResult.chunks,
    "Expected uploaded text parsing to create a document chunk."
  )
  const documentSourceSpan = yield* requireFirstEffect(
    parseResult.sourceSpans,
    "Expected uploaded text parsing to create a source span."
  )
  const evidenceService = createEvidenceService({
    createCitationId: createSequenceIdFactory(`ecite_examples_int_${runId}`),
    createClaimId: createSequenceIdFactory(`eclaim_examples_int_${runId}`),
  })
  const claim = yield* evidenceService.createClaimEffect({
    actor,
    claimText: "Customer data is encrypted at rest.",
    context: auditContext,
    createdByUserId: userRecord.id,
    organizationId: organizationRecord.id,
    sourceResource: {
      id: documentRecord.id,
      type: "document",
    },
    workspaceId: workspace.id,
  })
  yield* evidenceService.attachCitationEffect({
    actor,
    context: auditContext,
    documentChunkId: documentChunk.id,
    documentId: documentRecord.id,
    documentSourceSpanId: documentSourceSpan.id,
    documentVersionId: documentVersion.id,
    evidenceClaimId: claim.id,
    organizationId: organizationRecord.id,
    quoteHash: sha256(documentChunk.contentText),
    quoteText: documentChunk.contentText,
    relation: "supports",
  })
  const supportedClaim = yield* evidenceService.updateClaimSupportStatusEffect({
    actor,
    confidenceScore: 94,
    context: auditContext,
    evidenceClaimId: claim.id,
    organizationId: organizationRecord.id,
    supportStatus: "supported",
  })
  const exportsService = createExportsService({
    createId: createSequenceIdFactory(`export_artifact_examples_int_${runId}`),
    storage: storageService,
  })
  const agentToolsService = createToolsService({
    tools: [createRegisteredMarkdownExportTool(exportsService)],
  })
  const agentsService = createAgentsService({
    createArtifactId: createSequenceIdFactory(`agent_artifact_examples_int_${runId}`),
    createPermissionSnapshotId: createSequenceIdFactory(`agent_perm_examples_int_${runId}`),
    createProfileId: createSequenceIdFactory(`agent_profile_examples_int_${runId}`),
    createRunId: createSequenceIdFactory(`agent_run_examples_int_${runId}`),
    createStepId: createSequenceIdFactory(`agent_step_examples_int_${runId}`),
    createToolInvocationId: createSequenceIdFactory(`agent_tool_examples_int_${runId}`),
    tools: agentToolsService,
  })
  const agentContext = {
    actor,
    correlationId: auditContext.correlationId,
    organizationId: organizationRecord.id,
    requestId: auditContext.requestId,
    workspaceId: workspace.id,
  } satisfies AgentOrganizationContext
  const profile = yield* agentsService.createAgentProfileEffect(agentContext, {
    defaultModelProfile: "fast",
    description: "Materialized artifact workflow test profile.",
    name: "Artifact Workflow Agent",
    slug: `artifact-workflow-${runId}`,
  })
  const chatService = createChatService({
    createChatId: createSequenceIdFactory(`chat_examples_int_${runId}`),
    createMessageId: createSequenceIdFactory(`chatmsg_examples_int_${runId}`),
    createParticipantId: createSequenceIdFactory(`chatpart_examples_int_${runId}`),
    createStreamId: createSequenceIdFactory(`chatstream_examples_int_${runId}`),
  })
  const chatContext = {
    actor,
    context: auditContext,
    organizationId: organizationRecord.id,
    workspaceId: workspace.id,
  } satisfies ChatOrganizationContext
  const chat = yield* chatService.createChatEffect(chatContext, {
    ownerUserId: userRecord.id,
    title: "Evidence Packet Request",
    visibility: "private",
    workspaceId: workspace.id,
  })
  yield* chatService.addChatParticipantEffect(chatContext, {
    chatId: chat.id,
    participantType: "user",
    userId: userRecord.id,
    workspaceId: workspace.id,
  })
  yield* chatService.addChatParticipantEffect(chatContext, {
    agentProfileId: profile.id,
    chatId: chat.id,
    displayName: "Artifact Workflow Agent",
    participantType: "agent",
    workspaceId: workspace.id,
  })
  const userMessage = yield* chatService.postChatMessageEffect(chatContext, {
    chatId: chat.id,
    parts: [
      {
        text: "Create an evidence packet.",
        type: "text",
      },
    ],
    role: "user",
    source: "human",
    workspaceId: workspace.id,
  })
  const startedRun = yield* agentsService.startAgentRunEffect(agentContext, {
    agentProfileId: profile.id,
    allowedToolIds: [exportToolSurfaceIds.createMarkdownExport],
    chatId: chat.id,
    modelProfile: "fast",
    objective: "Create a Markdown evidence packet.",
    origin: "chat",
    permissions: ["export_artifact:create"],
    triggerMessageId: userMessage.id,
    workspaceId: workspace.id,
  })
  const stream = yield* chatService.startChatStreamEffect(chatContext, {
    agentRunId: startedRun.run.id,
    chatId: chat.id,
    workspaceId: workspace.id,
  })
  const exportArtifact = yield* exportsService.renderAndStoreExportEffect({
    actor,
    authorization: {
      actor: {
        organizationId: organizationRecord.id,
        type: "user",
        userId: userRecord.id,
        workspaceId: workspace.id,
      },
      permissionGrants: [
        {
          permissions: ["create"],
          resource: "export_artifact",
        },
      ],
    },
    context: auditContext,
    createdByUserId: userRecord.id,
    fileName: "evidence-packet.md",
    organizationId: organizationRecord.id,
    renderer: createMarkdownExportRenderer(),
    rendererInput: {
      body: [
        "## Evidence",
        "",
        supportedClaim.claimText,
        "",
        `Citation: ${documentChunk.contentText}`,
      ].join("\n"),
      title: "Evidence Packet",
    },
    sourceResource: {
      id: supportedClaim.id,
      type: "evidence.claim",
    },
    title: "Evidence Packet",
    workspaceId: workspace.id,
  })
  const exportStorageObjectId = yield* requireTextEffect(
    exportArtifact.storageObjectId,
    "Expected completed export to reference storage."
  )
  const exportStorageObject = yield* storageService.getStorageObjectEffect({
    owner: {
      organizationId: organizationRecord.id,
      type: "organization",
    },
    storageObjectId: exportStorageObjectId,
  })
  const toolInvocation = yield* agentsService.recordAgentToolInvocationEffect(agentContext, {
    agentRunId: startedRun.run.id,
    output: {
      byteSize: exportArtifact.byteSize,
      checksumSha256: exportArtifact.checksumSha256,
      exportArtifactId: exportArtifact.id,
      fileName: exportArtifact.fileName,
      format: "markdown",
      mimeType: "text/markdown",
      organizationId: exportArtifact.organizationId,
      sourceResource: {
        id: exportArtifact.sourceResourceId,
        type: exportArtifact.sourceResourceType,
      },
      status: "completed",
      storageObjectId: exportStorageObject.id,
      title: exportArtifact.title,
      workspaceId: exportArtifact.workspaceId,
    },
    redactedOutputJson: {
      exportArtifactId: exportArtifact.id,
      status: "completed",
    },
    status: "completed",
    toolCallId: `tool_call_examples_int_${runId}`,
    toolId: exportToolSurfaceIds.createMarkdownExport,
    toolName: exportToolSurfaceNames.createMarkdownExport,
  })
  yield* agentsService.recordAgentStepEffect(agentContext, {
    agentRunId: startedRun.run.id,
    kind: "tool_call",
    sequence: 0,
    status: "completed",
    summary: "Created Markdown evidence packet.",
    title: "Create Markdown export",
    toolInvocationId: toolInvocation.id,
  })
  yield* agentsService.recordAgentArtifactEffect(agentContext, {
    agentRunId: startedRun.run.id,
    artifactType: "export",
    label: exportArtifact.title,
    resourceId: exportArtifact.id,
    resourceType: "export_artifact",
    storageObjectId: exportStorageObject.id,
  })
  const completedRun = yield* agentsService.completeAgentRunEffect(agentContext, {
    agentRunId: startedRun.run.id,
  })
  const assistantMessage = yield* chatService.postChatMessageEffect(chatContext, {
    agentRunId: completedRun.id,
    chatId: chat.id,
    parts: [
      {
        exportArtifactId: exportArtifact.id,
        text: "I created the evidence packet.",
        type: "text",
      },
    ],
    role: "assistant",
    source: "agent",
    workspaceId: workspace.id,
  })
  yield* chatService.completeChatStreamEffect(chatContext, {
    chatId: chat.id,
    responseMessageId: assistantMessage.id,
    streamId: stream.id,
  })
  const resolvedExample = createResolvedExample({
    cleanupHints: createCleanupHints({
      agentRunId: completedRun.id,
      chatId: chat.id,
      documentId: documentRecord.id,
      evidenceClaimId: supportedClaim.id,
      exportArtifactId: exportArtifact.id,
      exportStorageObjectId: exportStorageObject.id,
      memberId: memberRecord.id,
      organizationId: organizationRecord.id,
      sourceStorageObjectId: sourceStorageObject.id,
      userId: userRecord.id,
      workspaceId: workspace.id,
    }),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    graph: createExampleGraph({
      agentRunId: completedRun.id,
      chatId: chat.id,
      documentChunkId: documentChunk.id,
      documentId: documentRecord.id,
      documentParseRunId: parseResult.parseRun.id,
      documentSourceSpanId: documentSourceSpan.id,
      documentVersionId: documentVersion.id,
      evidenceClaimId: supportedClaim.id,
      exportArtifactId: exportArtifact.id,
      exportStorageObjectId: exportStorageObject.id,
      memberId: memberRecord.id,
      organizationId: organizationRecord.id,
      sourceStorageObjectId: sourceStorageObject.id,
      userId: userRecord.id,
      workspaceId: workspace.id,
    }),
    id: `resolved_example_examples_int_${runId}`,
    metadataValues: {
      materialized: true,
      source: "db-backed-composition-test",
    },
    name: "artifact-workflow",
  })
  const documentChunks = yield* documentsService.listDocumentChunksEffect({
    documentVersionId: documentVersion.id,
    organizationId: organizationRecord.id,
  })

  return {
    agentRun: completedRun,
    chat,
    context: {
      agent: agentContext,
      chat: chatContext,
    },
    document: documentRecord,
    documentChunks,
    evidenceClaim: supportedClaim,
    exportArtifact,
    exportStorageObject,
    member: memberRecord,
    organization: organizationRecord,
    resolvedExample,
    sourceStorageObject,
    user: userRecord,
    workspace,
  } satisfies MaterializedArtifactWorkflow
})

function readMaterializedArtifactWorkflowEffect(input: MaterializedArtifactWorkflow) {
  return Effect.gen(function* () {
    const workspaceService = createWorkspacesService()
    const documentsService = createDocumentsService()
    const evidenceService = createEvidenceService()
    const exportsService = createExportsService()
    const agentsService = createAgentsService({
      tools: createToolsService({
        tools: [createRegisteredMarkdownExportTool(createExportsService())],
      }),
    })
    const chatService = createChatService()
    const storageService = createStorageService({
      getBlobService: () => createMemoryStorageBlobService(),
    })
    const firstChunk = yield* requireFirstEffect(
      input.documentChunks,
      "Expected materialized workflow to include a document chunk."
    )
    const workspace = yield* workspaceService.getWorkspaceEffect(
      {
        actorId: input.user.id,
        actorType: "user",
        organizationId: input.organization.id,
      },
      {
        workspaceId: input.workspace.id,
      }
    )
    const documentRecord = yield* documentsService.getDocumentEffect({
      documentId: input.document.id,
      organizationId: input.organization.id,
    })
    const chunks = yield* documentsService.listDocumentChunksEffect({
      documentVersionId: firstChunk.documentVersionId,
      organizationId: input.organization.id,
    })
    const claimBundle = yield* evidenceService.getClaimBundleEffect({
      evidenceClaimId: input.evidenceClaim.id,
      organizationId: input.organization.id,
    })
    const exportArtifact = yield* exportsService.getExportEffect({
      exportArtifactId: input.exportArtifact.id,
      organizationId: input.organization.id,
    })
    const exportStorageObject = yield* storageService.getStorageObjectEffect({
      owner: {
        organizationId: input.organization.id,
        type: "organization",
      },
      storageObjectId: input.exportStorageObject.id,
    })
    const agentRun = yield* agentsService.getAgentRunEffect(input.context.agent, {
      agentRunId: input.agentRun.id,
    })
    const chatTranscript = yield* chatService.getChatTranscriptEffect(input.context.chat, {
      chatId: input.chat.id,
    })

    return {
      agentRun,
      chatTranscript,
      chunks,
      claimBundle,
      document: documentRecord,
      exportArtifact,
      exportStorageObject,
      workspace,
    }
  })
}

async function seedAuthRecords(
  organizationRecord: OrganizationInsert,
  userRecord: UserInsert,
  memberRecord: MemberInsert
): Promise<void> {
  createdOrganizationIds.push(organizationRecord.id)
  createdUserIds.push(userRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)
  await dbClient.db.insert(user).values(userRecord)
  await dbClient.db.insert(member).values(memberRecord)
}

async function listAuditActions(organizationId: string): Promise<string[]> {
  const result = await dbClient.pool.query<{ action: string }>(
    'select "action" from "audit_event" where "organization_id" = $1 order by "created_at", "id"',
    [organizationId]
  )

  return result.rows.map((row) => row.action)
}

function createExampleGraph(input: {
  readonly agentRunId: string
  readonly chatId: string
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentParseRunId: string
  readonly documentSourceSpanId: string
  readonly documentVersionId: string
  readonly evidenceClaimId: string
  readonly exportArtifactId: string
  readonly exportStorageObjectId: string
  readonly memberId: string
  readonly organizationId: string
  readonly sourceStorageObjectId: string
  readonly userId: string
  readonly workspaceId: string
}): ExampleGraphInput {
  return {
    agentRunIds: [input.agentRunId],
    chatIds: [input.chatId],
    documentIds: [input.documentId],
    evidenceClaimIds: [input.evidenceClaimId],
    exportArtifactIds: [input.exportArtifactId],
    organizationId: input.organizationId,
    primaryResourceKey: createExampleResourceKey("workspace", input.workspaceId),
    resources: [
      resource("@repo/auth", "organization", input.organizationId, "Acme Security Review"),
      resource("@repo/auth", "user", input.userId, "Acme Admin"),
      resource("@repo/auth", "member", input.memberId),
      resource("@repo/workspaces", "workspace", input.workspaceId, "Security Questionnaire"),
      resource("@repo/storage", "storage_object", input.sourceStorageObjectId, "Security Policy"),
      resource("@repo/documents", "document", input.documentId, "Security Policy"),
      resource("@repo/documents", "document_version", input.documentVersionId),
      resource("@repo/documents", "document_parse_run", input.documentParseRunId),
      resource("@repo/documents", "document_chunk", input.documentChunkId),
      resource("@repo/documents", "document_source_span", input.documentSourceSpanId),
      resource("@repo/evidence", "evidence_claim", input.evidenceClaimId),
      resource(
        "@repo/evidence",
        "evidence_citation_source",
        input.documentSourceSpanId,
        "Security Policy Citation",
        "referenced"
      ),
      resource("@repo/exports", "export_artifact", input.exportArtifactId, "Evidence Packet"),
      resource("@repo/storage", "storage_object", input.exportStorageObjectId, "Evidence Packet"),
      resource("@repo/agents", "agent_run", input.agentRunId),
      resource("@repo/chat", "chat", input.chatId, "Evidence Packet Request"),
    ],
    storageObjectIds: [input.sourceStorageObjectId, input.exportStorageObjectId],
    userIds: [input.userId],
    workspaceId: input.workspaceId,
  }
}

function createCleanupHints(input: {
  readonly agentRunId: string
  readonly chatId: string
  readonly documentId: string
  readonly evidenceClaimId: string
  readonly exportArtifactId: string
  readonly exportStorageObjectId: string
  readonly memberId: string
  readonly organizationId: string
  readonly sourceStorageObjectId: string
  readonly userId: string
  readonly workspaceId: string
}): readonly ExampleCleanupHintInput[] {
  return [
    cleanupHint(10, "delete", "chat", input.chatId),
    cleanupHint(20, "delete", "agent_run", input.agentRunId),
    cleanupHint(30, "delete", "export_artifact", input.exportArtifactId),
    cleanupHint(40, "delete", "evidence_claim", input.evidenceClaimId),
    cleanupHint(50, "delete", "document", input.documentId),
    cleanupHint(60, "delete", "storage_object", input.exportStorageObjectId),
    cleanupHint(70, "delete", "storage_object", input.sourceStorageObjectId),
    cleanupHint(80, "delete", "workspace", input.workspaceId),
    cleanupHint(90, "delete", "member", input.memberId),
    cleanupHint(100, "delete", "user", input.userId),
    cleanupHint(110, "delete", "organization", input.organizationId),
  ]
}

function resource(
  ownerPackage: string,
  resourceType: string,
  resourceId: string,
  label?: string | null,
  lifecycle: ExampleResourceReferenceInput["lifecycle"] = "created"
): ExampleResourceReferenceInput {
  return {
    label: label ?? null,
    lifecycle,
    ownerPackage,
    resourceId,
    resourceType,
  }
}

function cleanupHint(
  order: number,
  operation: ExampleCleanupHintInput["operation"],
  resourceType: string,
  resourceId: string
): ExampleCleanupHintInput {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}

function reserveAndUploadTextEffect(input: {
  readonly body: string
  readonly contentType: string
  readonly createdByUserId: string
  readonly originalFilename: string
  readonly organizationId: string
  readonly purpose: "document" | "export"
  readonly storageService: ReturnType<typeof createStorageService>
}) {
  return Effect.gen(function* () {
    const checksumSha256 = sha256(input.body)
    const storageObject = yield* input.storageService.reserveStorageObjectEffect({
      byteSize: new TextEncoder().encode(input.body).byteLength,
      checksumSha256,
      contentType: input.contentType,
      createdByUserId: input.createdByUserId,
      originalFilename: input.originalFilename,
      owner: {
        organizationId: input.organizationId,
        type: "organization",
      },
      purpose: input.purpose,
      visibility: "private",
    })
    const uploaded = yield* input.storageService.uploadReservedStorageObjectEffect({
      body: input.body,
      checksumSha256,
      owner: {
        organizationId: input.organizationId,
        type: "organization",
      },
      storageObjectId: storageObject.id,
    })

    return uploaded.storageObject
  })
}

function createMemoryStorageBlobService(): StorageBlobService {
  const objects = new Map<string, { readonly contentText: string; readonly contentType: string }>()

  const uploadEffect: StorageBlobService["uploadStorageObjectBlobEffect"] = (input) =>
    Effect.gen(function* () {
      const contentText = yield* storageBlobBodyToTextEffect(input.body)

      objects.set(input.objectKey, {
        contentText,
        contentType: input.contentType ?? "application/octet-stream",
      })

      return createStorageUploadResult(input.objectKey, input.contentType)
    })
  const readEffect: StorageBlobService["readStorageObjectBlobTextEffect"] = (input) =>
    Effect.gen(function* () {
      const object = objects.get(input.objectKey)

      if (!object) {
        return yield* Effect.fail(
          new StorageBlobNotFoundError({
            objectKey: input.objectKey,
          })
        )
      }

      return createStorageTextResult(input.objectKey, object)
    })
  const deleteEffect: StorageBlobService["deleteStorageObjectBlobEffect"] = (input) =>
    Effect.sync(() => {
      objects.delete(input.objectKey)
    })

  return {
    deleteStorageObjectBlobEffect: deleteEffect,
    deleteStorageObjectEffect: deleteEffect,
    readStorageObjectBlobTextEffect: readEffect,
    readStorageObjectTextEffect: readEffect,
    uploadStorageObjectBlobEffect: uploadEffect,
    uploadStorageObjectEffect: uploadEffect,
  }
}

function storageBlobBodyToTextEffect(body: StorageBlobBody): Effect.Effect<string> {
  if (typeof body === "string") {
    return Effect.succeed(body)
  }

  if (body instanceof Uint8Array) {
    return Effect.succeed(new TextDecoder().decode(body))
  }

  if (body instanceof ArrayBuffer) {
    return Effect.succeed(new TextDecoder().decode(body))
  }

  if (body instanceof Blob) {
    return Effect.promise(() => body.text())
  }

  return Effect.succeed(String(body))
}

function createStorageTextResult(
  objectKey: string,
  object: { readonly contentText: string; readonly contentType: string }
): StorageProviderTextResult {
  return {
    byteSize: new TextEncoder().encode(object.contentText).byteLength,
    contentText: object.contentText,
    contentType: object.contentType,
    etag: `etag_${objectKey}`,
  }
}

function createStorageUploadResult(
  objectKey: string,
  contentType = "application/octet-stream"
): StorageProviderUploadResult {
  return {
    contentDisposition: "inline",
    contentType,
    downloadUrl: `https://example.invalid/${objectKey}?download=1`,
    etag: `etag_${objectKey}`,
    pathname: objectKey,
    url: `https://example.invalid/${objectKey}`,
  }
}

function createSequenceIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}

function requireFirstEffect<T>(records: readonly T[], message: string): Effect.Effect<T> {
  return Effect.sync(() => {
    const record = records[0]

    if (!record) {
      throw new Error(message)
    }

    return record
  })
}

function requireTextEffect(
  value: string | null | undefined,
  message: string
): Effect.Effect<string> {
  return Effect.sync(() => {
    if (!value) {
      throw new Error(message)
    }

    return value
  })
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}
