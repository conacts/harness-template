import type { AuditService } from "@repo/audit"
import type { RegisteredTool, ToolSchema, ToolsService } from "@repo/tools"
import type { Effect } from "effect"

import type {
  AgentApprovalRequestStatus,
  AgentJsonObject,
  AgentOrganizationContext,
  AgentRunOrigin,
  AgentRunStepKind,
  AgentRunStepStatus,
  AgentToolInvocationStatus,
} from "../agents.js"
import type { AgentsServiceError } from "../errors.js"
import type {
  AgentApprovalRequestRecord,
  AgentArtifactRecord,
  AgentPermissionSnapshotRecord,
  AgentProfileRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentsRepository,
  AgentToolInvocationRecord,
} from "../repository/index.js"
import type { AgentArtifactLinkValidator } from "./artifact-links.js"
import type { AgentExecutionLinkValidator } from "./execution-links.js"
import type { RunAgentsLifecycleTransactionEffect } from "./transactions/types.js"

export type { RunAgentsLifecycleTransactionEffect } from "./transactions/types.js"

export type AgentsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type CreateAgentProfileInput = {
  readonly defaultModelProfile: string
  readonly description?: string | null
  readonly instructionsVersion?: string | null
  readonly metadataJson?: AgentJsonObject | null
  readonly name: string
  readonly slug: string
}

export type StartAgentRunInput = {
  readonly agentProfileId?: string | null
  readonly allowedToolIds?: readonly string[]
  readonly approvalPolicyJson?: AgentJsonObject | null
  readonly budgetJson?: AgentJsonObject | null
  readonly chatId?: string | null
  readonly chatStreamId?: string | null
  readonly correlationId?: string | null
  readonly idempotencyKey?: string | null
  readonly modelProfile?: string | null
  readonly objective: string
  readonly origin: AgentRunOrigin
  readonly permissions?: readonly string[]
  readonly policyJson?: AgentJsonObject | null
  readonly requestId?: string | null
  readonly triggerMessageId?: string | null
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
}

export type StartAgentRunResult = {
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly run: AgentRunRecord
}

export type ListAgentRunsInput = {
  readonly cursor?: string
  readonly limit?: number
  readonly status?: AgentRunRecord["status"]
  readonly workspaceId?: string | null
}

export type AgentRunPage = {
  readonly nextCursor: string | null
  readonly runs: readonly AgentRunRecord[]
  readonly total: number
}

export type RecordAgentStepInput = {
  readonly agentRunId: string
  readonly aiGenerationId?: string | null
  readonly approvalRequestId?: string | null
  readonly completedAt?: Date | null
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly failedAt?: Date | null
  readonly kind: AgentRunStepKind
  readonly metadataJson?: AgentJsonObject | null
  readonly sequence: number
  readonly startedAt?: Date | null
  readonly status: AgentRunStepStatus
  readonly summary?: string | null
  readonly title: string
  readonly toolInvocationId?: string | null
}

export type RecordAgentToolInvocationInput = {
  readonly agentRunId: string
  readonly aiGenerationId?: string | null
  readonly approvalRequired?: boolean
  readonly canceledAt?: Date | null
  readonly completedAt?: Date | null
  readonly deniedAt?: Date | null
  readonly error?: unknown
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly failedAt?: Date | null
  readonly input?: unknown
  readonly inputHash?: string | null
  readonly output?: unknown
  readonly outputHash?: string | null
  readonly redactedInputJson?: AgentJsonObject | null
  readonly redactedOutputJson?: AgentJsonObject | null
  readonly startedAt?: Date | null
  readonly status?: AgentToolInvocationStatus
  readonly toolCallId?: string | null
  readonly toolId: string
  readonly toolName?: string
}

export type PreflightAgentToolInvocationInput<TOutput = unknown> = {
  readonly agentRunId: string
  readonly input?: unknown
  readonly inputSchema: unknown
  readonly outputSchema: ToolSchema<TOutput>
  readonly toolCallId?: string | null
  readonly toolId: string
  readonly toolName?: string
}

export type ClaimAgentToolInvocationInput = {
  readonly agentRunId: string
  readonly toolCallId: string
  readonly toolId: string
  readonly toolName?: string
}

export type PreflightAgentToolInvocationResult<TOutput = unknown> = {
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly registeredTool: RegisteredTool<TOutput>
  readonly run: AgentRunRecord
  readonly toolInvocation: AgentToolInvocationRecord | null
}

export type RecordAgentArtifactInput = {
  readonly agentRunId: string
  readonly artifactType: string
  readonly chatMessageId?: string | null
  readonly documentId?: string | null
  readonly label?: string | null
  readonly metadataJson?: AgentJsonObject | null
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
}

export type RequestAgentApprovalInput = {
  readonly agentRunId: string
  readonly expiresAt?: Date | null
  readonly metadataJson?: AgentJsonObject | null
  readonly reason: string
  readonly toolInvocationId?: string | null
}

export type RequestAgentToolApprovalInput = {
  readonly agentRunId: string
  readonly aiGenerationId?: string | null
  readonly expiresAt?: Date | null
  readonly input?: unknown
  readonly inputHash?: string | null
  readonly metadataJson?: AgentJsonObject | null
  readonly reason: string
  readonly redactedInputJson?: AgentJsonObject | null
  readonly toolCallId: string
  readonly toolId: string
  readonly toolName?: string
}

export type ResolveAgentApprovalInput = {
  readonly approvalRequestId: string
  readonly resolvedByUserId?: string | null
  readonly status: Exclude<AgentApprovalRequestStatus, "pending">
}

export type CompleteAgentRunInput = {
  readonly agentRunId: string
}

export type FailAgentRunInput = {
  readonly agentRunId: string
  readonly errorCode?: string | null
  readonly errorMessage: string
}

export type CancelAgentRunInput = {
  readonly agentRunId: string
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
}

export type AgentsServiceEffect<T> = Effect.Effect<T, AgentsServiceError>

export type AgentResourceLinkTargetInput = {
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: "agent_artifact" | "agent_run"
}

export type AgentResourceLinkTarget = {
  readonly id: string
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type AgentsService = {
  readonly cancelAgentRunEffect: (
    context: AgentOrganizationContext,
    input: CancelAgentRunInput
  ) => AgentsServiceEffect<AgentRunRecord>
  readonly claimAgentToolInvocationEffect: (
    context: AgentOrganizationContext,
    input: ClaimAgentToolInvocationInput
  ) => AgentsServiceEffect<AgentToolInvocationRecord>
  readonly checkHealthEffect: () => AgentsServiceEffect<AgentsHealth>
  readonly completeAgentRunEffect: (
    context: AgentOrganizationContext,
    input: CompleteAgentRunInput
  ) => AgentsServiceEffect<AgentRunRecord>
  readonly createAgentProfileEffect: (
    context: AgentOrganizationContext,
    input: CreateAgentProfileInput
  ) => AgentsServiceEffect<AgentProfileRecord>
  readonly failAgentRunEffect: (
    context: AgentOrganizationContext,
    input: FailAgentRunInput
  ) => AgentsServiceEffect<AgentRunRecord>
  readonly getAgentRunEffect: (
    context: AgentOrganizationContext,
    input: { readonly agentRunId: string }
  ) => AgentsServiceEffect<AgentRunRecord>
  readonly getAgentResourceLinkTargetEffect: (
    input: AgentResourceLinkTargetInput
  ) => AgentsServiceEffect<AgentResourceLinkTarget | null>
  readonly listAgentRunsEffect: (
    context: AgentOrganizationContext,
    input?: ListAgentRunsInput
  ) => AgentsServiceEffect<readonly AgentRunRecord[]>
  readonly listAgentRunsPageEffect: (
    context: AgentOrganizationContext,
    input?: ListAgentRunsInput
  ) => AgentsServiceEffect<AgentRunPage>
  readonly getNextAgentRunStepSequenceEffect: (
    context: AgentOrganizationContext,
    input: { readonly agentRunId: string }
  ) => AgentsServiceEffect<number>
  readonly preflightAgentToolInvocationEffect: <TOutput>(
    context: AgentOrganizationContext,
    input: PreflightAgentToolInvocationInput<TOutput>
  ) => AgentsServiceEffect<PreflightAgentToolInvocationResult<TOutput>>
  readonly recordAgentArtifactEffect: (
    context: AgentOrganizationContext,
    input: RecordAgentArtifactInput
  ) => AgentsServiceEffect<AgentArtifactRecord>
  readonly recordAgentStepEffect: (
    context: AgentOrganizationContext,
    input: RecordAgentStepInput
  ) => AgentsServiceEffect<AgentRunStepRecord>
  readonly recordAgentToolInvocationEffect: (
    context: AgentOrganizationContext,
    input: RecordAgentToolInvocationInput
  ) => AgentsServiceEffect<AgentToolInvocationRecord>
  readonly requestAgentApprovalEffect: (
    context: AgentOrganizationContext,
    input: RequestAgentApprovalInput
  ) => AgentsServiceEffect<AgentApprovalRequestRecord>
  readonly requestAgentToolApprovalEffect: (
    context: AgentOrganizationContext,
    input: RequestAgentToolApprovalInput
  ) => AgentsServiceEffect<{
    readonly approval: AgentApprovalRequestRecord
    readonly toolInvocation: AgentToolInvocationRecord
  }>
  readonly resolveAgentApprovalEffect: (
    context: AgentOrganizationContext,
    input: ResolveAgentApprovalInput
  ) => AgentsServiceEffect<AgentApprovalRequestRecord>
  readonly startAgentRunEffect: (
    context: AgentOrganizationContext,
    input: StartAgentRunInput
  ) => AgentsServiceEffect<StartAgentRunResult>
}

export type AgentsPersistenceMode = "custom-transaction" | "database" | "direct"

export type AgentsRepositoryResolver = () => AgentsRepository | Promise<AgentsRepository>

type CreateAgentsServiceCommonOptions = {
  readonly artifactLinks?: AgentArtifactLinkValidator
  readonly createApprovalRequestId?: () => string
  readonly createArtifactId?: () => string
  readonly createPermissionSnapshotId?: () => string
  readonly createProfileId?: () => string
  readonly createRunId?: () => string
  readonly createStepId?: () => string
  readonly createToolInvocationId?: () => string
  readonly cursorSigningKey?: string
  readonly executionLinks?: AgentExecutionLinkValidator
  readonly now?: () => Date
  readonly packageName?: string
  readonly tools?: ToolsService
}

type CreateDatabaseAgentsServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectAgentsServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: AgentsRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionAgentsServiceOptions = {
  readonly audit?: never
  readonly getRepository: AgentsRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunAgentsLifecycleTransactionEffect
}

export type CreateAgentsServiceOptions = CreateAgentsServiceCommonOptions &
  (
    | CreateCustomTransactionAgentsServiceOptions
    | CreateDatabaseAgentsServiceOptions
    | CreateDirectAgentsServiceOptions
  )
