import type {
  AgentArtifactRecord,
  AgentOrganizationContext,
  AgentPermissionSnapshotRecord,
  AgentProfileRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentToolInvocationRecord,
} from "@repo/agents"
import type {
  ChatMessageRecord,
  ChatOrganizationContext,
  ChatParticipantRecord,
  ChatRecord,
  ChatStreamRecord,
} from "@repo/chat"
import type { MemberInsert, OrganizationInsert, UserInsert } from "@repo/db/testing"
import type { DocumentChunkRecord, DocumentRecord } from "@repo/documents"
import type { EvidenceClaimRecord } from "@repo/evidence"
import type { ExportArtifactRecord } from "@repo/exports"
import type { StorageObjectRecord, StorageService } from "@repo/storage"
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

export type ArtifactWorkflowMaterializationContext = {
  readonly actor: ArtifactWorkflowActor
  readonly auditContext: ArtifactWorkflowAuditContext
  readonly organizationId: string
  readonly runId: string
  readonly storageService: StorageService
  readonly userId: string
  readonly workspaceId: string
}

export type MaterializedArtifactWorkflow = {
  readonly agentArtifact: AgentArtifactRecord
  readonly agentPermissionSnapshot: AgentPermissionSnapshotRecord
  readonly agentProfile: AgentProfileRecord
  readonly agentRun: AgentRunRecord
  readonly agentRunStep: AgentRunStepRecord
  readonly agentToolInvocation: AgentToolInvocationRecord
  readonly chat: ChatRecord
  readonly chatAgentParticipant: ChatParticipantRecord
  readonly chatAssistantMessage: ChatMessageRecord
  readonly chatStream: ChatStreamRecord
  readonly chatUserMessage: ChatMessageRecord
  readonly chatUserParticipant: ChatParticipantRecord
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
  readonly resolvedExample: ResolvedExample<"artifact-workflow">
  readonly sourceStorageObject: StorageObjectRecord
  readonly user: UserInsert
  readonly workspace: WorkspaceRecord
}

export const artifactWorkflowMaterializerTargetBrand = Symbol(
  "examples.artifactWorkflowMaterializerTarget"
)

export type ArtifactWorkflowMaterializerTargetInput = {
  readonly databaseUrl: string
  readonly harnessDatabaseName: string
  readonly harnessWorkspace: string
  readonly nodeEnv?: "development" | "production" | "test"
  readonly vercelEnv?: "development" | "preview" | "production"
}

export type ArtifactWorkflowMaterializerTarget = {
  readonly [artifactWorkflowMaterializerTargetBrand]: true
  readonly databaseUrl: string
  readonly harnessDatabaseName: string
  readonly harnessWorkspace: string
  readonly nodeEnv: "development" | "production" | "test" | null
  readonly safety: "local-development-only"
  readonly vercelEnv: "development" | "preview" | "production" | null
}

export type MaterializeArtifactWorkflowExampleInput = {
  readonly dbClient: DbClientModule
  readonly onCreatedOrganizationId?: (organizationId: string) => void
  readonly onCreatedUserId?: (userId: string) => void
  readonly runId: string
  readonly sourceResolvedExample: ResolvedExample
  readonly target: ArtifactWorkflowMaterializerTarget
}
