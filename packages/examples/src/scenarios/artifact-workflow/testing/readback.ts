import { Effect } from "effect"

import { createAgentsService } from "@repo/agents"
import type { AgentRunRecord } from "@repo/agents"
import { createChatService } from "@repo/chat"
import type { ChatTranscript } from "@repo/chat"
import { createDocumentsService } from "@repo/documents"
import type {
  DocumentChunkRecord,
  DocumentRecord,
  DocumentsAccessAuthorizationInput,
} from "@repo/documents"
import { createEvidenceService } from "@repo/evidence"
import type { EvidenceAccessAuthorizationInput, EvidenceClaimBundle } from "@repo/evidence"
import { createExportsService, createRegisteredMarkdownExportTool } from "@repo/exports"
import type { ExportAccessAuthorizationInput, ExportArtifactRecord } from "@repo/exports"
import { createStorageService } from "@repo/storage"
import type { StorageObjectRecord } from "@repo/storage"
import { createToolsService } from "@repo/tools"
import { createWorkspacesService } from "@repo/workspaces"
import type { WorkspaceAccessAuthorizationInput, WorkspaceRecord } from "@repo/workspaces"

import type { MaterializedArtifactWorkflow } from "./materialize.js"
import { createMemoryStorageBlobService } from "./storage.js"
import type { DbClientModule } from "./types.js"

export type MaterializedArtifactWorkflowReadback = {
  readonly agentRun: AgentRunRecord
  readonly chatTranscript: ChatTranscript
  readonly chunks: readonly DocumentChunkRecord[]
  readonly claimBundle: EvidenceClaimBundle
  readonly document: DocumentRecord
  readonly exportArtifact: ExportArtifactRecord
  readonly exportStorageObject: StorageObjectRecord
  readonly workspace: WorkspaceRecord
}

export function readMaterializedArtifactWorkflowEffect(
  input: MaterializedArtifactWorkflow
): Effect.Effect<MaterializedArtifactWorkflowReadback, unknown> {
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
        authorization: createWorkspaceAuthorization(input.organization.id, input.user.id, ["read"]),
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
      authorization: createDocumentAuthorization(input.organization.id),
      documentVersionId: firstChunk.documentVersionId,
      organizationId: input.organization.id,
    })
    const claimBundle = yield* evidenceService.getClaimBundleEffect({
      authorization: createEvidenceAuthorization(input.organization.id),
      evidenceClaimId: input.evidenceClaim.id,
      organizationId: input.organization.id,
    })
    const exportArtifact = yield* exportsService.getExportEffect({
      authorization: createExportAuthorization(input.organization.id),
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

function createWorkspaceAuthorization(
  organizationId: string,
  userId: string,
  permissions: readonly string[]
): WorkspaceAccessAuthorizationInput {
  return {
    actor: {
      organizationId,
      type: "user",
      userId,
    },
    permissionGrants: [{ permissions, resource: "workspace" }],
  }
}

function createDocumentAuthorization(organizationId: string): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `artifact_workflow_documents_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [{ permissions: ["read"], resource: "document_chunk" }],
  }
}

function createEvidenceAuthorization(organizationId: string): EvidenceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `artifact_workflow_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["read"], resource: "evidence_claim" },
      { permissions: ["read"], resource: "evidence_citation" },
    ],
  }
}

function createExportAuthorization(organizationId: string): ExportAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `artifact_workflow_exports_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [{ permissions: ["read"], resource: "export_artifact" }],
  }
}

export function listArtifactWorkflowAuditActionsEffect(input: {
  readonly dbClient: DbClientModule
  readonly organizationId: string
}): Effect.Effect<readonly string[]> {
  return Effect.promise(async () => {
    const result = await input.dbClient.pool.query<{ action: string }>(
      'select "action" from "audit_event" where "organization_id" = $1 order by "created_at", "id"',
      [input.organizationId]
    )

    return result.rows.map((row) => row.action)
  })
}

function requireFirstEffect<T>(records: readonly T[], message: string): Effect.Effect<T> {
  return Effect.sync(() => {
    const record = records[0]

    if (record === undefined) {
      throw new Error(message)
    }

    return record
  })
}
