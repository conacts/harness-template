import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiCommandEffect } from "./shared.js"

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
  return yield* runApiCommandEffect<AgentProfileResponse>(
    "agents create-profile",
    "/agents/profiles",
    options,
    {
      body: {
        defaultModelProfile: options.defaultModelProfile,
        description: options.description,
        instructionsVersion: options.instructionsVersion,
        metadataJson: options.metadataJson,
        name: options.name,
        slug: options.slug,
      },
      method: "POST",
    }
  )
})

const runAgentRunStartEffect = Effect.fn("cli.commands.agents.startRun")(function* (
  options: AgentRunStartOptions
) {
  return yield* runApiCommandEffect<AgentStartRunResponse>(
    "agents start-run",
    "/agents/runs",
    options,
    {
      body: {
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
      },
      method: "POST",
    }
  )
})

const runAgentRunListEffect = Effect.fn("cli.commands.agents.listRuns")(function* (
  options: AgentRunListOptions
) {
  return yield* runApiCommandEffect<AgentRunListResponse>(
    "agents list-runs",
    buildAgentRunListPath(options),
    options
  )
})

const runAgentRunGetEffect = Effect.fn("cli.commands.agents.getRun")(function* (
  options: AgentRunGetOptions
) {
  return yield* runApiCommandEffect<AgentRunResponse>(
    "agents get-run",
    buildAgentRunPath(options.agentRunId),
    options
  )
})

const runAgentRunCompleteEffect = Effect.fn("cli.commands.agents.completeRun")(function* (
  options: AgentRunCompleteOptions
) {
  return yield* runApiCommandEffect<AgentRunResponse>(
    "agents complete-run",
    `${buildAgentRunPath(options.agentRunId)}/complete`,
    options,
    {
      body: undefined,
      method: "POST",
    }
  )
})

const runAgentRunFailEffect = Effect.fn("cli.commands.agents.failRun")(function* (
  options: AgentRunFailOptions
) {
  return yield* runApiCommandEffect<AgentRunResponse>(
    "agents fail-run",
    `${buildAgentRunPath(options.agentRunId)}/fail`,
    options,
    {
      body: {
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
      },
      method: "POST",
    }
  )
})

const runAgentRunCancelEffect = Effect.fn("cli.commands.agents.cancelRun")(function* (
  options: AgentRunCancelOptions
) {
  return yield* runApiCommandEffect<AgentRunResponse>(
    "agents cancel-run",
    `${buildAgentRunPath(options.agentRunId)}/cancel`,
    options,
    {
      body: {
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
      },
      method: "POST",
    }
  )
})

const runAgentStepRecordEffect = Effect.fn("cli.commands.agents.recordStep")(function* (
  options: AgentStepRecordOptions
) {
  return yield* runApiCommandEffect<AgentRunStepResponse>(
    "agents record-step",
    `${buildAgentRunPath(options.agentRunId)}/steps`,
    options,
    {
      body: {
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
      },
      method: "POST",
    }
  )
})

const runAgentToolInvocationRecordEffect = Effect.fn("cli.commands.agents.recordToolInvocation")(
  function* (options: AgentToolInvocationRecordOptions) {
    return yield* runApiCommandEffect<AgentToolInvocationResponse>(
      "agents record-tool-invocation",
      `${buildAgentRunPath(options.agentRunId)}/tool-invocations`,
      options,
      {
        body: {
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
        },
        method: "POST",
      }
    )
  }
)

const runAgentApprovalRequestEffect = Effect.fn("cli.commands.agents.requestApproval")(function* (
  options: AgentApprovalRequestOptions
) {
  return yield* runApiCommandEffect<AgentApprovalResponse>(
    "agents request-approval",
    `${buildAgentRunPath(options.agentRunId)}/approvals`,
    options,
    {
      body: {
        expiresAt: options.expiresAt,
        metadataJson: options.metadataJson,
        reason: options.reason,
        toolInvocationId: options.toolInvocationId,
      },
      method: "POST",
    }
  )
})

const runAgentToolApprovalRequestEffect = Effect.fn("cli.commands.agents.requestToolApproval")(
  function* (options: AgentToolApprovalRequestOptions) {
    return yield* runApiCommandEffect<AgentToolApprovalResponse>(
      "agents request-tool-approval",
      `${buildAgentRunPath(options.agentRunId)}/tool-approvals`,
      options,
      {
        body: {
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
        },
        method: "POST",
      }
    )
  }
)

const runAgentApprovalResolveEffect = Effect.fn("cli.commands.agents.resolveApproval")(function* (
  options: AgentApprovalResolveOptions
) {
  return yield* runApiCommandEffect<AgentApprovalResponse>(
    "agents resolve-approval",
    `/agents/approvals/${encodeURIComponent(options.approvalRequestId)}/resolve`,
    options,
    {
      body: {
        resolvedByUserId: options.resolvedByUserId,
        status: options.status,
      },
      method: "POST",
    }
  )
})

const runAgentArtifactRecordEffect = Effect.fn("cli.commands.agents.recordArtifact")(function* (
  options: AgentArtifactRecordOptions
) {
  return yield* runApiCommandEffect<AgentArtifactResponse>(
    "agents record-artifact",
    `${buildAgentRunPath(options.agentRunId)}/artifacts`,
    options,
    {
      body: {
        artifactType: options.artifactType,
        chatMessageId: options.chatMessageId,
        documentId: options.documentId,
        label: options.label,
        metadataJson: options.metadataJson,
        resourceId: options.resourceId,
        resourceType: options.resourceType,
        storageObjectId: options.storageObjectId,
      },
      method: "POST",
    }
  )
})

function buildAgentRunPath(agentRunId: string): string {
  return `/agents/runs/${encodeURIComponent(agentRunId)}`
}

function buildAgentRunListPath(options: AgentRunListOptions): string {
  const query = new URLSearchParams()

  if (options.limit !== undefined) {
    query.set("limit", String(options.limit))
  }

  if (options.status) {
    query.set("status", options.status)
  }

  if (options.workspaceId) {
    query.set("workspaceId", options.workspaceId)
  }

  const suffix = query.toString()

  return suffix ? `/agents/runs?${suffix}` : "/agents/runs"
}
