import type { ApiActorContext } from "@repo/auth"
import type { AgentsService } from "@repo/agents"
import type { Effect } from "effect"

import type { AgentsApiServiceError } from "../errors.js"
import type {
  AgentApprovalRequestResponse,
  AgentArtifactResponse,
  AgentProfileResponse,
  AgentRunListQuery,
  AgentRunListResponse,
  AgentRunResponse,
  AgentRunStepResponse,
  AgentToolInvocationResponse,
  CancelAgentRunRequest,
  CreateAgentProfileRequest,
  FailAgentRunRequest,
  RecordAgentArtifactRequest,
  RecordAgentStepRequest,
  RecordAgentToolInvocationRequest,
  RequestAgentApprovalRequest,
  RequestAgentToolApprovalRequest,
  RequestAgentToolApprovalResponse,
  ResolveAgentApprovalRequest,
  StartAgentRunRequest,
  StartAgentRunResponse,
} from "../schemas.js"

export type AgentsApiServiceEffect<T> = Effect.Effect<T, AgentsApiServiceError>

export type AgentsApiService = {
  readonly cancelRunEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: CancelAgentRunRequest
    }
  ) => AgentsApiServiceEffect<AgentRunResponse>
  readonly completeRunEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
    }
  ) => AgentsApiServiceEffect<AgentRunResponse>
  readonly createProfileEffect: (
    actor: ApiActorContext,
    input: CreateAgentProfileRequest
  ) => AgentsApiServiceEffect<AgentProfileResponse>
  readonly failRunEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: FailAgentRunRequest
    }
  ) => AgentsApiServiceEffect<AgentRunResponse>
  readonly getRunEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
    }
  ) => AgentsApiServiceEffect<AgentRunResponse>
  readonly listRunsEffect: (
    actor: ApiActorContext,
    input: AgentRunListQuery
  ) => AgentsApiServiceEffect<AgentRunListResponse>
  readonly recordArtifactEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RecordAgentArtifactRequest
    }
  ) => AgentsApiServiceEffect<AgentArtifactResponse>
  readonly recordStepEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RecordAgentStepRequest
    }
  ) => AgentsApiServiceEffect<AgentRunStepResponse>
  readonly recordToolInvocationEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RecordAgentToolInvocationRequest
    }
  ) => AgentsApiServiceEffect<AgentToolInvocationResponse>
  readonly requestApprovalEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RequestAgentApprovalRequest
    }
  ) => AgentsApiServiceEffect<AgentApprovalRequestResponse>
  readonly requestToolApprovalEffect: (
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RequestAgentToolApprovalRequest
    }
  ) => AgentsApiServiceEffect<RequestAgentToolApprovalResponse>
  readonly resolveApprovalEffect: (
    actor: ApiActorContext,
    input: {
      readonly approvalRequestId: string
      readonly values: ResolveAgentApprovalRequest
    }
  ) => AgentsApiServiceEffect<AgentApprovalRequestResponse>
  readonly startRunEffect: (
    actor: ApiActorContext,
    input: StartAgentRunRequest
  ) => AgentsApiServiceEffect<StartAgentRunResponse>
}

export type CreateAgentsApiServiceOptions = {
  readonly agents?: AgentsService
}
