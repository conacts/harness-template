import type { Effect } from "effect"

import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"
import type {
  AgentApprovalRequest as AgentApprovalRequestRow,
  AgentArtifact as AgentArtifactRow,
  AgentPermissionSnapshot as AgentPermissionSnapshotRow,
  AgentProfile as AgentProfileRow,
  AgentRun as AgentRunRow,
  AgentRunStep as AgentRunStepRow,
  AgentToolInvocation as AgentToolInvocationRow,
} from "@repo/db/schema"

import type {
  AgentActorType,
  AgentApprovalRequestStatus,
  AgentJsonObject,
  AgentRunOrigin,
  AgentRunStatus,
  AgentRunStepKind,
  AgentRunStepStatus,
  AgentToolInvocationStatus,
} from "../agents.js"
import type { AgentsRepositoryError } from "../errors.js"

export type AgentsDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select" | "update">

export type AgentProfileRecord = AgentProfileRow
export type AgentRunRecord = AgentRunRow
export type AgentPermissionSnapshotRecord = AgentPermissionSnapshotRow
export type AgentRunStepRecord = AgentRunStepRow
export type AgentToolInvocationRecord = AgentToolInvocationRow
export type AgentApprovalRequestRecord = AgentApprovalRequestRow
export type AgentArtifactRecord = AgentArtifactRow

export type AgentRunPageAnchor = {
  readonly createdAt: string
  readonly id: string
}

export type AgentRunRecordPage = {
  readonly nextAnchor: AgentRunPageAnchor | null
  readonly runs: readonly AgentRunRecord[]
  readonly total: number
}

export type AgentChatLinkRecord = {
  readonly id: string
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type AgentChatMessageLinkRecord = {
  readonly chatId: string
  readonly id: string
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type AgentChatStreamLinkRecord = {
  readonly chatId: string
  readonly id: string
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type CreateAgentProfileRecordInput = {
  readonly defaultModelProfile: string
  readonly description?: string | null
  readonly id: string
  readonly instructionsVersion?: string | null
  readonly metadataJson?: AgentJsonObject | null
  readonly name: string
  readonly organizationId?: string | null
  readonly slug: string
}

export type CreateAgentRunRecordInput = {
  readonly agentProfileId?: string | null
  readonly allowedToolIdsJson: readonly string[]
  readonly budgetJson?: AgentJsonObject | null
  readonly chatId?: string | null
  readonly chatStreamId?: string | null
  readonly correlationId?: string | null
  readonly id: string
  readonly idempotencyKey?: string | null
  readonly initiatingActorId?: string | null
  readonly initiatingActorType: AgentActorType
  readonly modelProfile: string
  readonly objective: string
  readonly organizationId: string
  readonly origin: AgentRunOrigin
  readonly policyJson?: AgentJsonObject | null
  readonly requestId?: string | null
  readonly startedAt: Date
  readonly triggerMessageId?: string | null
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
}

export type CreateAgentPermissionSnapshotRecordInput = {
  readonly actorId?: string | null
  readonly actorType: AgentActorType
  readonly agentRunId: string
  readonly allowedToolIdsJson: readonly string[]
  readonly approvalPolicyJson?: AgentJsonObject | null
  readonly budgetJson?: AgentJsonObject | null
  readonly id: string
  readonly organizationId: string
  readonly permissionsJson: readonly string[]
  readonly workspaceId?: string | null
}

export type ListAgentRunsRecordInput = {
  readonly limit: number
  readonly organizationId: string
  readonly status?: AgentRunStatus
  readonly workspaceId?: string | null
}

export type ListAgentRunsPageRecordInput = ListAgentRunsRecordInput & {
  readonly cursor?: AgentRunPageAnchor
}

export type UpdateAgentRunStatusRecordInput = {
  readonly agentRunId: string
  readonly organizationId: string
  readonly values: {
    readonly canceledAt?: Date | null
    readonly completedAt?: Date | null
    readonly errorCode?: string | null
    readonly errorMessage?: string | null
    readonly failedAt?: Date | null
    readonly startedAt?: Date | null
    readonly status: AgentRunStatus
  }
}

export type CreateAgentRunStepRecordInput = {
  readonly agentRunId: string
  readonly aiGenerationId?: string | null
  readonly approvalRequestId?: string | null
  readonly completedAt?: Date | null
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly failedAt?: Date | null
  readonly id: string
  readonly kind: AgentRunStepKind
  readonly metadataJson?: AgentJsonObject | null
  readonly organizationId: string
  readonly sequence: number
  readonly startedAt?: Date | null
  readonly status: AgentRunStepStatus
  readonly summary?: string | null
  readonly title: string
  readonly toolInvocationId?: string | null
  readonly workspaceId?: string | null
}

export type CreateAgentToolInvocationRecordInput = {
  readonly agentRunId: string
  readonly aiGenerationId?: string | null
  readonly approvalRequired: boolean
  readonly canceledAt?: Date | null
  readonly completedAt?: Date | null
  readonly deniedAt?: Date | null
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly failedAt?: Date | null
  readonly id: string
  readonly inputHash?: string | null
  readonly organizationId: string
  readonly outputHash?: string | null
  readonly redactedInputJson?: AgentJsonObject | null
  readonly redactedOutputJson?: AgentJsonObject | null
  readonly startedAt?: Date | null
  readonly status: AgentToolInvocationStatus
  readonly toolCallId?: string | null
  readonly toolId: string
  readonly toolName: string
  readonly workspaceId?: string | null
}

export type UpdateAgentToolInvocationStatusRecordInput = {
  readonly expectedStatus?: AgentToolInvocationStatus
  readonly organizationId: string
  readonly toolInvocationId: string
  readonly values: {
    readonly aiGenerationId?: string | null
    readonly approvalRequired?: boolean
    readonly canceledAt?: Date | null
    readonly completedAt?: Date | null
    readonly deniedAt?: Date | null
    readonly errorCode?: string | null
    readonly errorMessage?: string | null
    readonly failedAt?: Date | null
    readonly inputHash?: string | null
    readonly outputHash?: string | null
    readonly redactedInputJson?: AgentJsonObject | null
    readonly redactedOutputJson?: AgentJsonObject | null
    readonly startedAt?: Date | null
    readonly status: AgentToolInvocationStatus
  }
}

export type CreateAgentApprovalRequestRecordInput = {
  readonly agentRunId: string
  readonly createdAt?: Date
  readonly expiresAt?: Date | null
  readonly id: string
  readonly metadataJson?: AgentJsonObject | null
  readonly organizationId: string
  readonly reason: string
  readonly requestedByActorId?: string | null
  readonly requestedByActorType: AgentActorType
  readonly toolInvocationId?: string | null
  readonly workspaceId?: string | null
}

export type UpdateAgentApprovalRequestStatusRecordInput = {
  readonly approvalRequestId: string
  readonly organizationId: string
  readonly values: {
    readonly resolvedAt: Date
    readonly resolvedByUserId?: string | null
    readonly status: Exclude<AgentApprovalRequestStatus, "pending">
  }
}

export type CreateAgentArtifactRecordInput = {
  readonly agentRunId: string
  readonly artifactType: string
  readonly chatMessageId?: string | null
  readonly documentId?: string | null
  readonly id: string
  readonly label?: string | null
  readonly metadataJson?: AgentJsonObject | null
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId?: string | null
}

export type AgentsRepository = {
  readonly createAgentApprovalRequestEffect: (
    input: CreateAgentApprovalRequestRecordInput
  ) => Effect.Effect<AgentApprovalRequestRecord, AgentsRepositoryError>
  readonly createAgentArtifactEffect: (
    input: CreateAgentArtifactRecordInput
  ) => Effect.Effect<AgentArtifactRecord, AgentsRepositoryError>
  readonly createAgentPermissionSnapshotEffect: (
    input: CreateAgentPermissionSnapshotRecordInput
  ) => Effect.Effect<AgentPermissionSnapshotRecord, AgentsRepositoryError>
  readonly createAgentProfileEffect: (
    input: CreateAgentProfileRecordInput
  ) => Effect.Effect<AgentProfileRecord, AgentsRepositoryError>
  readonly createAgentRunEffect: (
    input: CreateAgentRunRecordInput
  ) => Effect.Effect<AgentRunRecord, AgentsRepositoryError>
  readonly createAgentRunStepEffect: (
    input: CreateAgentRunStepRecordInput
  ) => Effect.Effect<AgentRunStepRecord, AgentsRepositoryError>
  readonly createAgentToolInvocationEffect: (
    input: CreateAgentToolInvocationRecordInput
  ) => Effect.Effect<AgentToolInvocationRecord, AgentsRepositoryError>
  readonly findAgentApprovalRequestByIdEffect: (input: {
    readonly approvalRequestId: string
    readonly organizationId: string
  }) => Effect.Effect<AgentApprovalRequestRecord | null, AgentsRepositoryError>
  readonly findAgentArtifactByIdEffect: (input: {
    readonly agentArtifactId: string
    readonly organizationId: string
  }) => Effect.Effect<AgentArtifactRecord | null, AgentsRepositoryError>
  readonly findAgentProfileByIdEffect: (input: {
    readonly agentProfileId: string
    readonly organizationId: string
  }) => Effect.Effect<AgentProfileRecord | null, AgentsRepositoryError>
  readonly findAgentPermissionSnapshotByRunIdEffect: (input: {
    readonly agentRunId: string
    readonly organizationId: string
  }) => Effect.Effect<AgentPermissionSnapshotRecord | null, AgentsRepositoryError>
  readonly findAgentRunByIdEffect: (input: {
    readonly agentRunId: string
    readonly organizationId: string
  }) => Effect.Effect<AgentRunRecord | null, AgentsRepositoryError>
  readonly findAgentToolInvocationByIdEffect: (input: {
    readonly organizationId: string
    readonly toolInvocationId: string
  }) => Effect.Effect<AgentToolInvocationRecord | null, AgentsRepositoryError>
  readonly findAgentToolInvocationByToolCallIdEffect: (input: {
    readonly agentRunId: string
    readonly organizationId: string
    readonly toolCallId: string
  }) => Effect.Effect<AgentToolInvocationRecord | null, AgentsRepositoryError>
  readonly findMaxAgentRunStepSequenceEffect: (input: {
    readonly agentRunId: string
    readonly organizationId: string
  }) => Effect.Effect<number | null, AgentsRepositoryError>
  readonly findLatestAgentApprovalRequestByToolInvocationIdEffect: (input: {
    readonly organizationId: string
    readonly toolInvocationId: string
  }) => Effect.Effect<AgentApprovalRequestRecord | null, AgentsRepositoryError>
  readonly hasPendingAgentApprovalRequestsByRunIdEffect: (input: {
    readonly agentRunId: string
    readonly organizationId: string
  }) => Effect.Effect<boolean, AgentsRepositoryError>
  readonly findChatByIdEffect: (input: {
    readonly chatId: string
  }) => Effect.Effect<AgentChatLinkRecord | null, AgentsRepositoryError>
  readonly findChatMessageByIdEffect: (input: {
    readonly chatMessageId: string
  }) => Effect.Effect<AgentChatMessageLinkRecord | null, AgentsRepositoryError>
  readonly findChatStreamByIdEffect: (input: {
    readonly chatStreamId: string
  }) => Effect.Effect<AgentChatStreamLinkRecord | null, AgentsRepositoryError>
  readonly listAgentRunsPageEffect: (
    input: ListAgentRunsPageRecordInput
  ) => Effect.Effect<AgentRunRecordPage, AgentsRepositoryError>
  readonly updateAgentApprovalRequestStatusEffect: (
    input: UpdateAgentApprovalRequestStatusRecordInput
  ) => Effect.Effect<AgentApprovalRequestRecord | null, AgentsRepositoryError>
  readonly updateAgentRunStatusEffect: (
    input: UpdateAgentRunStatusRecordInput
  ) => Effect.Effect<AgentRunRecord | null, AgentsRepositoryError>
  readonly updateAgentToolInvocationStatusEffect: (
    input: UpdateAgentToolInvocationStatusRecordInput
  ) => Effect.Effect<AgentToolInvocationRecord | null, AgentsRepositoryError>
}
