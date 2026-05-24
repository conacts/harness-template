import { createHash } from "node:crypto"

import { Effect } from "effect"

import { createAgentsService } from "@repo/agents"
import type { AgentOrganizationContext, AgentRunRecord } from "@repo/agents"
import { createChatService } from "@repo/chat"
import type { ChatOrganizationContext, ChatRecord } from "@repo/chat"
import { member, organization, user } from "@repo/db/schema"
import {
  buildMember,
  buildOrganization,
  buildUser,
  type MemberInsert,
  type OrganizationInsert,
  type UserInsert,
} from "@repo/db/testing"
import { createDocumentsService } from "@repo/documents"
import type { DocumentChunkRecord, DocumentRecord } from "@repo/documents"
import { createEvidenceService } from "@repo/evidence"
import type { EvidenceClaimRecord } from "@repo/evidence"
import {
  createExportsService,
  createMarkdownExportRenderer,
  createRegisteredMarkdownExportTool,
  exportToolSurfaceIds,
  exportToolSurfaceNames,
} from "@repo/exports"
import type { ExportArtifactRecord } from "@repo/exports"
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
import { createWorkspacesService } from "@repo/workspaces"
import type { WorkspaceActorContext, WorkspaceRecord } from "@repo/workspaces"

import { createResolvedExample } from "../../../resolved-examples/index.js"
import type { ResolvedExample } from "../../../resolved-examples/index.js"
import { artifactWorkflowExampleDate, artifactWorkflowExampleName } from "../definition.js"
import {
  createMaterializedArtifactWorkflowCleanupHints,
  createMaterializedArtifactWorkflowGraph,
} from "../graph.js"

export type DbClientModule = typeof import("@repo/db/client")

export type MaterializedArtifactWorkflow = {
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

export type MaterializeArtifactWorkflowExampleInput = {
  readonly dbClient: DbClientModule
  readonly onCreatedOrganizationId?: (organizationId: string) => void
  readonly onCreatedUserId?: (userId: string) => void
  readonly runId: string
}

export const materializeArtifactWorkflowExampleEffect = Effect.fn(
  "examples.testing.materializeArtifactWorkflow"
)(function* (input: MaterializeArtifactWorkflowExampleInput) {
  const organizationRecord = buildOrganization({
    id: `org_examples_int_${input.runId}`,
    name: "Acme Security Review",
    slug: `examples-int-${input.runId}`,
  })
  const userRecord = buildUser({
    email: `examples-int-${input.runId}@example.test`,
    id: `user_examples_int_${input.runId}`,
    name: "Acme Admin",
  })
  const memberRecord = buildMember({
    id: `member_examples_int_${input.runId}`,
    organizationId: organizationRecord.id,
    role: "admin",
    userId: userRecord.id,
  })

  yield* Effect.promise(() =>
    seedAuthRecords({
      dbClient: input.dbClient,
      memberRecord,
      onCreatedOrganizationId: input.onCreatedOrganizationId,
      onCreatedUserId: input.onCreatedUserId,
      organizationRecord,
      userRecord,
    })
  )

  const actor = {
    id: userRecord.id,
    type: "user",
  } satisfies AgentOrganizationContext["actor"]
  const auditContext = {
    correlationId: `corr_examples_int_${input.runId}`,
    requestId: `req_examples_int_${input.runId}`,
  }
  const workspaceActor = {
    actorId: userRecord.id,
    actorType: "user",
    configId: null,
    environment: "test",
    organizationId: organizationRecord.id,
  } satisfies WorkspaceActorContext
  const workspace = yield* createWorkspacesService().createWorkspaceEffect(workspaceActor, {
    name: "Security Questionnaire",
    organizationId: organizationRecord.id,
    slug: `security-questionnaire-${input.runId}`,
  })
  const storageBlobService = createMemoryStorageBlobService()
  const storageService = createStorageService({
    createId: createSequenceIdFactory(`obj_examples_int_${input.runId}`),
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
    createChunkId: createSequenceIdFactory(`docchunk_examples_int_${input.runId}`),
    createDocumentId: createSequenceIdFactory(`doc_examples_int_${input.runId}`),
    createParseRunId: createSequenceIdFactory(`docparse_examples_int_${input.runId}`),
    createSourceSpanId: createSequenceIdFactory(`docspan_examples_int_${input.runId}`),
    createVersionId: createSequenceIdFactory(`docver_examples_int_${input.runId}`),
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
    createCitationId: createSequenceIdFactory(`ecite_examples_int_${input.runId}`),
    createClaimId: createSequenceIdFactory(`eclaim_examples_int_${input.runId}`),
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
    createId: createSequenceIdFactory(`export_artifact_examples_int_${input.runId}`),
    storage: storageService,
  })
  const agentToolsService = createToolsService({
    tools: [createRegisteredMarkdownExportTool(exportsService)],
  })
  const agentsService = createAgentsService({
    createArtifactId: createSequenceIdFactory(`agent_artifact_examples_int_${input.runId}`),
    createPermissionSnapshotId: createSequenceIdFactory(`agent_perm_examples_int_${input.runId}`),
    createProfileId: createSequenceIdFactory(`agent_profile_examples_int_${input.runId}`),
    createRunId: createSequenceIdFactory(`agent_run_examples_int_${input.runId}`),
    createStepId: createSequenceIdFactory(`agent_step_examples_int_${input.runId}`),
    createToolInvocationId: createSequenceIdFactory(`agent_tool_examples_int_${input.runId}`),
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
    slug: `artifact-workflow-${input.runId}`,
  })
  const chatService = createChatService({
    createChatId: createSequenceIdFactory(`chat_examples_int_${input.runId}`),
    createMessageId: createSequenceIdFactory(`chatmsg_examples_int_${input.runId}`),
    createParticipantId: createSequenceIdFactory(`chatpart_examples_int_${input.runId}`),
    createStreamId: createSequenceIdFactory(`chatstream_examples_int_${input.runId}`),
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
    toolCallId: `tool_call_examples_int_${input.runId}`,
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
  const documentChunks = yield* documentsService.listDocumentChunksEffect({
    documentVersionId: documentVersion.id,
    organizationId: organizationRecord.id,
  })
  const resolvedExample = createResolvedExample({
    cleanupHints: createMaterializedArtifactWorkflowCleanupHints({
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
    createdAt: artifactWorkflowExampleDate,
    graph: createMaterializedArtifactWorkflowGraph({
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
    id: `resolved_example_examples_int_${input.runId}`,
    metadataValues: {
      materialized: true,
      source: "db-backed-composition-test",
    },
    name: artifactWorkflowExampleName,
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

export function createMemoryStorageBlobService(): StorageBlobService {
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

async function seedAuthRecords(input: {
  readonly dbClient: DbClientModule
  readonly memberRecord: MemberInsert
  readonly onCreatedOrganizationId?: (organizationId: string) => void
  readonly onCreatedUserId?: (userId: string) => void
  readonly organizationRecord: OrganizationInsert
  readonly userRecord: UserInsert
}): Promise<void> {
  input.onCreatedOrganizationId?.(input.organizationRecord.id)
  input.onCreatedUserId?.(input.userRecord.id)

  await input.dbClient.db.insert(organization).values(input.organizationRecord)
  await input.dbClient.db.insert(user).values(input.userRecord)
  await input.dbClient.db.insert(member).values(input.memberRecord)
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
