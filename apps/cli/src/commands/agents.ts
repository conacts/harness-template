import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

export type AgentProfileResponse = OperationResponse<"createAgentProfile", 201>
export type AgentStartRunResponse = OperationResponse<"startAgentRun", 201>
export type AgentRunListResponse = OperationResponse<"listAgentRuns", 200>
export type AgentRunResponse = OperationResponse<"getAgentRun", 200>
export type AgentRunStepResponse = OperationResponse<"recordAgentStep", 201>
export type AgentToolInvocationResponse = OperationResponse<"recordAgentToolInvocation", 201>
export type AgentApprovalResponse = OperationResponse<"requestAgentApproval", 201>
export type AgentToolApprovalResponse = OperationResponse<"requestAgentToolApproval", 201>
export type AgentArtifactResponse = OperationResponse<"recordAgentArtifact", 201>

export type AgentProfileCreateOptions = CommandOptions & OperationRequestBody<"createAgentProfile">
export type AgentRunStartOptions = CommandOptions & OperationRequestBody<"startAgentRun">
export type AgentRunListOptions = CommandOptions & OperationQuery<"listAgentRuns">
export type AgentRunGetOptions = CommandOptions & OperationPathParams<"getAgentRun">
export type AgentRunCompleteOptions = CommandOptions & OperationPathParams<"completeAgentRun">
export type AgentRunFailOptions = CommandOptions &
  OperationPathParams<"failAgentRun"> &
  OperationRequestBody<"failAgentRun">
export type AgentRunCancelOptions = CommandOptions &
  OperationPathParams<"cancelAgentRun"> &
  OperationRequestBody<"cancelAgentRun">
export type AgentStepRecordOptions = CommandOptions &
  OperationPathParams<"recordAgentStep"> &
  OperationRequestBody<"recordAgentStep">
export type AgentToolInvocationRecordOptions = CommandOptions &
  OperationPathParams<"recordAgentToolInvocation"> &
  OperationRequestBody<"recordAgentToolInvocation">
export type AgentApprovalRequestOptions = CommandOptions &
  OperationPathParams<"requestAgentApproval"> &
  OperationRequestBody<"requestAgentApproval">
export type AgentToolApprovalRequestOptions = CommandOptions &
  OperationPathParams<"requestAgentToolApproval"> &
  OperationRequestBody<"requestAgentToolApproval">
export type AgentApprovalResolveOptions = CommandOptions &
  OperationPathParams<"resolveAgentApproval"> &
  OperationRequestBody<"resolveAgentApproval">
export type AgentArtifactRecordOptions = CommandOptions &
  OperationPathParams<"recordAgentArtifact"> &
  OperationRequestBody<"recordAgentArtifact">

export function runAgentProfileCreate(
  options: AgentProfileCreateOptions
): Promise<CliResult<AgentProfileResponse>> {
  return Effect.runPromise(runAgentProfileCreateEffect(options))
}

export function runAgentRunStart(
  options: AgentRunStartOptions
): Promise<CliResult<AgentStartRunResponse>> {
  return Effect.runPromise(runAgentRunStartEffect(options))
}

export function runAgentRunList(
  options: AgentRunListOptions
): Promise<CliResult<AgentRunListResponse>> {
  return Effect.runPromise(runAgentRunListEffect(options))
}

export function runAgentRunGet(options: AgentRunGetOptions): Promise<CliResult<AgentRunResponse>> {
  return Effect.runPromise(runAgentRunGetEffect(options))
}

export function runAgentRunComplete(
  options: AgentRunCompleteOptions
): Promise<CliResult<AgentRunResponse>> {
  return Effect.runPromise(runAgentRunCompleteEffect(options))
}

export function runAgentRunFail(
  options: AgentRunFailOptions
): Promise<CliResult<AgentRunResponse>> {
  return Effect.runPromise(runAgentRunFailEffect(options))
}

export function runAgentRunCancel(
  options: AgentRunCancelOptions
): Promise<CliResult<AgentRunResponse>> {
  return Effect.runPromise(runAgentRunCancelEffect(options))
}

export function runAgentStepRecord(
  options: AgentStepRecordOptions
): Promise<CliResult<AgentRunStepResponse>> {
  return Effect.runPromise(runAgentStepRecordEffect(options))
}

export function runAgentToolInvocationRecord(
  options: AgentToolInvocationRecordOptions
): Promise<CliResult<AgentToolInvocationResponse>> {
  return Effect.runPromise(runAgentToolInvocationRecordEffect(options))
}

export function runAgentApprovalRequest(
  options: AgentApprovalRequestOptions
): Promise<CliResult<AgentApprovalResponse>> {
  return Effect.runPromise(runAgentApprovalRequestEffect(options))
}

export function runAgentToolApprovalRequest(
  options: AgentToolApprovalRequestOptions
): Promise<CliResult<AgentToolApprovalResponse>> {
  return Effect.runPromise(runAgentToolApprovalRequestEffect(options))
}

export function runAgentApprovalResolve(
  options: AgentApprovalResolveOptions
): Promise<CliResult<AgentApprovalResponse>> {
  return Effect.runPromise(runAgentApprovalResolveEffect(options))
}

export function runAgentArtifactRecord(
  options: AgentArtifactRecordOptions
): Promise<CliResult<AgentArtifactResponse>> {
  return Effect.runPromise(runAgentArtifactRecordEffect(options))
}

const runAgentProfileCreateEffect = Effect.fn("cli.commands.agents.createProfile")(function* (
  options: AgentProfileCreateOptions
) {
  return yield* runApiOperationCommandEffect<AgentProfileResponse>(
    "agents create-profile",
    options,
    (client) =>
      client.agents.createProfileEffect({
        defaultModelProfile: options.defaultModelProfile,
        description: options.description,
        instructionsVersion: options.instructionsVersion,
        metadataJson: options.metadataJson,
        name: options.name,
        slug: options.slug,
      })
  )
})

const runAgentRunStartEffect = Effect.fn("cli.commands.agents.startRun")(function* (
  options: AgentRunStartOptions
) {
  return yield* runApiOperationCommandEffect<AgentStartRunResponse>(
    "agents start-run",
    options,
    (client) =>
      client.agents.startRunEffect({
        agentProfileId: options.agentProfileId,
        allowedToolIds: options.allowedToolIds,
        approvalPolicyJson: options.approvalPolicyJson,
        budgetJson: options.budgetJson,
        chatId: options.chatId,
        chatStreamId: options.chatStreamId,
        correlationId: options.correlationId,
        idempotencyKey: options.idempotencyKey,
        modelProfile: options.modelProfile,
        objective: options.objective,
        origin: options.origin,
        permissions: options.permissions,
        policyJson: options.policyJson,
        requestId: options.requestId,
        triggerMessageId: options.triggerMessageId,
        workflowRunId: options.workflowRunId,
        workspaceId: options.workspaceId,
      })
  )
})

const runAgentRunListEffect = Effect.fn("cli.commands.agents.listRuns")(function* (
  options: AgentRunListOptions
) {
  return yield* runApiOperationCommandEffect<AgentRunListResponse>(
    "agents list-runs",
    options,
    (client) =>
      client.agents.listRunsEffect({
        limit: options.limit,
        status: options.status,
        workspaceId: options.workspaceId,
      })
  )
})

const runAgentRunGetEffect = Effect.fn("cli.commands.agents.getRun")(function* (
  options: AgentRunGetOptions
) {
  return yield* runApiOperationCommandEffect<AgentRunResponse>(
    "agents get-run",
    options,
    (client) =>
      client.agents.getRunEffect({
        agentRunId: options.agentRunId,
      })
  )
})

const runAgentRunCompleteEffect = Effect.fn("cli.commands.agents.completeRun")(function* (
  options: AgentRunCompleteOptions
) {
  return yield* runApiOperationCommandEffect<AgentRunResponse>(
    "agents complete-run",
    options,
    (client) =>
      client.agents.completeRunEffect({
        agentRunId: options.agentRunId,
      })
  )
})

const runAgentRunFailEffect = Effect.fn("cli.commands.agents.failRun")(function* (
  options: AgentRunFailOptions
) {
  return yield* runApiOperationCommandEffect<AgentRunResponse>(
    "agents fail-run",
    options,
    (client) =>
      client.agents.failRunEffect({
        agentRunId: options.agentRunId,
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
      })
  )
})

const runAgentRunCancelEffect = Effect.fn("cli.commands.agents.cancelRun")(function* (
  options: AgentRunCancelOptions
) {
  return yield* runApiOperationCommandEffect<AgentRunResponse>(
    "agents cancel-run",
    options,
    (client) =>
      client.agents.cancelRunEffect({
        agentRunId: options.agentRunId,
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
      })
  )
})

const runAgentStepRecordEffect = Effect.fn("cli.commands.agents.recordStep")(function* (
  options: AgentStepRecordOptions
) {
  return yield* runApiOperationCommandEffect<AgentRunStepResponse>(
    "agents record-step",
    options,
    (client) =>
      client.agents.recordStepEffect({
        agentRunId: options.agentRunId,
        aiGenerationId: options.aiGenerationId,
        approvalRequestId: options.approvalRequestId,
        completedAt: options.completedAt,
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
        failedAt: options.failedAt,
        kind: options.kind,
        metadataJson: options.metadataJson,
        sequence: options.sequence,
        startedAt: options.startedAt,
        status: options.status,
        summary: options.summary,
        title: options.title,
        toolInvocationId: options.toolInvocationId,
      })
  )
})

const runAgentToolInvocationRecordEffect = Effect.fn("cli.commands.agents.recordToolInvocation")(
  function* (options: AgentToolInvocationRecordOptions) {
    return yield* runApiOperationCommandEffect<AgentToolInvocationResponse>(
      "agents record-tool-invocation",
      options,
      (client) =>
        client.agents.recordToolInvocationEffect({
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          approvalRequired: options.approvalRequired,
          canceledAt: options.canceledAt,
          completedAt: options.completedAt,
          deniedAt: options.deniedAt,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
          failedAt: options.failedAt,
          input: options.input,
          inputHash: options.inputHash,
          output: options.output,
          outputHash: options.outputHash,
          redactedInputJson: options.redactedInputJson,
          redactedOutputJson: options.redactedOutputJson,
          startedAt: options.startedAt,
          status: options.status,
          toolCallId: options.toolCallId,
          toolId: options.toolId,
          toolName: options.toolName,
        })
    )
  }
)

const runAgentApprovalRequestEffect = Effect.fn("cli.commands.agents.requestApproval")(function* (
  options: AgentApprovalRequestOptions
) {
  return yield* runApiOperationCommandEffect<AgentApprovalResponse>(
    "agents request-approval",
    options,
    (client) =>
      client.agents.requestApprovalEffect({
        agentRunId: options.agentRunId,
        expiresAt: options.expiresAt,
        metadataJson: options.metadataJson,
        reason: options.reason,
        toolInvocationId: options.toolInvocationId,
      })
  )
})

const runAgentToolApprovalRequestEffect = Effect.fn("cli.commands.agents.requestToolApproval")(
  function* (options: AgentToolApprovalRequestOptions) {
    return yield* runApiOperationCommandEffect<AgentToolApprovalResponse>(
      "agents request-tool-approval",
      options,
      (client) =>
        client.agents.requestToolApprovalEffect({
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          expiresAt: options.expiresAt,
          input: options.input,
          inputHash: options.inputHash,
          metadataJson: options.metadataJson,
          reason: options.reason,
          redactedInputJson: options.redactedInputJson,
          toolCallId: options.toolCallId,
          toolId: options.toolId,
          toolName: options.toolName,
        })
    )
  }
)

const runAgentApprovalResolveEffect = Effect.fn("cli.commands.agents.resolveApproval")(function* (
  options: AgentApprovalResolveOptions
) {
  return yield* runApiOperationCommandEffect<AgentApprovalResponse>(
    "agents resolve-approval",
    options,
    (client) =>
      client.agents.resolveApprovalEffect({
        approvalRequestId: options.approvalRequestId,
        resolvedByUserId: options.resolvedByUserId,
        status: options.status,
      })
  )
})

const runAgentArtifactRecordEffect = Effect.fn("cli.commands.agents.recordArtifact")(function* (
  options: AgentArtifactRecordOptions
) {
  return yield* runApiOperationCommandEffect<AgentArtifactResponse>(
    "agents record-artifact",
    options,
    (client) =>
      client.agents.recordArtifactEffect({
        agentRunId: options.agentRunId,
        artifactType: options.artifactType,
        chatMessageId: options.chatMessageId,
        documentId: options.documentId,
        label: options.label,
        metadataJson: options.metadataJson,
        resourceId: options.resourceId,
        resourceType: options.resourceType,
        storageObjectId: options.storageObjectId,
      })
  )
})
