import type { AgentOrganizationContext, AgentRunRecord } from "@repo/agents"
import type { ChatOrganizationContext, ChatRecord } from "@repo/chat"
import type { MemberInsert, OrganizationInsert, UserInsert } from "@repo/db/testing"
import type { DocumentChunkRecord, DocumentRecord } from "@repo/documents"
import type { EvidenceClaimRecord } from "@repo/evidence"
import type { ExportArtifactRecord } from "@repo/exports"
import type { StorageObjectRecord } from "@repo/storage"
import type { WorkspaceRecord } from "@repo/workspaces"

import type { ResolvedExample } from "../../../resolved-examples/index.js"

export type DbClientModule = typeof import("@repo/db/client")

export type ArtifactWorkflowAuditContext = {
  readonly correlationId: string
  readonly requestId: string
}

export type ArtifactWorkflowActor = {
  readonly id: string
  readonly type: "user"
}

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
