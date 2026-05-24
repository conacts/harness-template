import type { ApiActorContext } from "@repo/auth"
import type { AgentsService } from "@repo/agents"
import { Effect } from "effect"

import type {
  AgentRunListQuery,
  CancelAgentRunRequest,
  CreateAgentProfileRequest,
  FailAgentRunRequest,
  RecordAgentArtifactRequest,
  RecordAgentStepRequest,
  RecordAgentToolInvocationRequest,
  RequestAgentApprovalRequest,
  RequestAgentToolApprovalRequest,
  ResolveAgentApprovalRequest,
  StartAgentRunRequest,
} from "../schemas.js"
import {
  createAgentContextEffect,
  normalizeOptionalAgentJsonObject,
  parseOptionalDate,
} from "./context.js"
import type { AgentRunDispatcher } from "./runtime-dispatch.js"
import {
  serializeApproval,
  serializeArtifact,
  serializeProfile,
  serializeRun,
  serializeRunEvent,
  serializeStartRunResult,
  serializeStep,
  serializeToolInvocation,
} from "./serializers.js"

export const createProfileEffect = Effect.fn("api.agents.service.createProfile")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: CreateAgentProfileRequest
) {
  const context = yield* createAgentContextEffect(actor)
  const profile = yield* agents.createAgentProfileEffect(context, {
    defaultModelProfile: input.defaultModelProfile,
    description: input.description,
    instructionsVersion: input.instructionsVersion,
    metadataJson: normalizeOptionalAgentJsonObject(input.metadataJson),
    name: input.name,
    slug: input.slug,
  })

  return serializeProfile(profile)
})

export const startRunEffect = Effect.fn("api.agents.service.startRun")(function* (
  agents: AgentsService,
  runtimeDispatcher: AgentRunDispatcher | undefined,
  actor: ApiActorContext,
  input: StartAgentRunRequest
) {
  const context = yield* createAgentContextEffect(actor)
  const result = yield* agents.startAgentRunEffect(context, {
    agentProfileId: input.agentProfileId,
    allowedToolIds: input.allowedToolIds,
    approvalPolicyJson: normalizeOptionalAgentJsonObject(input.approvalPolicyJson),
    budgetJson: normalizeOptionalAgentJsonObject(input.budgetJson),
    chatId: input.chatId,
    chatStreamId: input.chatStreamId,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    modelProfile: input.modelProfile,
    objective: input.objective,
    origin: input.origin,
    permissions: input.permissions,
    policyJson: normalizeOptionalAgentJsonObject(input.policyJson),
    requestId: input.requestId,
    triggerMessageId: input.triggerMessageId,
    workflowRunId: input.workflowRunId,
    workspaceId: input.workspaceId,
  })

  const response = serializeStartRunResult(result)

  if (runtimeDispatcher) {
    const dispatchError = yield* runtimeDispatcher
      .dispatchAgentRunEffect(response)
      .pipe(Effect.flip, Effect.option)

    if (dispatchError._tag === "Some") {
      yield* agents
        .failAgentRunEffect(context, {
          agentRunId: response.run.id,
          errorCode: "agent_runtime_dispatch_failed",
          errorMessage: dispatchError.value.message,
        })
        .pipe(Effect.ignore)

      return yield* Effect.fail(dispatchError.value)
    }
  }

  return response
})

export const getRunEffect = Effect.fn("api.agents.service.getRun")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const run = yield* agents.getAgentRunEffect(context, {
    agentRunId: input.agentRunId,
  })

  return serializeRun(run)
})

export const listRunsEffect = Effect.fn("api.agents.service.listRuns")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: AgentRunListQuery
) {
  const context = yield* createAgentContextEffect(actor)
  const runs = yield* agents.listAgentRunsEffect(context, input)

  return {
    runs: runs.map(serializeRun),
    total: runs.length,
  }
})

export const listRunEventsEffect = Effect.fn("api.agents.service.listRunEvents")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const events = yield* agents.listAgentRunEventsEffect(context, {
    agentRunId: input.agentRunId,
  })

  return {
    events: events.map(serializeRunEvent),
    total: events.length,
  }
})

export const listRunStepsEffect = Effect.fn("api.agents.service.listRunSteps")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const steps = yield* agents.listAgentRunStepsEffect(context, {
    agentRunId: input.agentRunId,
  })

  return {
    steps: steps.map(serializeStep),
    total: steps.length,
  }
})

export const listRunToolInvocationsEffect = Effect.fn("api.agents.service.listRunToolInvocations")(
  function* (
    agents: AgentsService,
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
    }
  ) {
    const context = yield* createAgentContextEffect(actor)
    const toolInvocations = yield* agents.listAgentRunToolInvocationsEffect(context, {
      agentRunId: input.agentRunId,
    })

    return {
      toolInvocations: toolInvocations.map(serializeToolInvocation),
      total: toolInvocations.length,
    }
  }
)

export const listRunArtifactsEffect = Effect.fn("api.agents.service.listRunArtifacts")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const artifacts = yield* agents.listAgentRunArtifactsEffect(context, {
    agentRunId: input.agentRunId,
  })

  return {
    artifacts: artifacts.map(serializeArtifact),
    total: artifacts.length,
  }
})

export const completeRunEffect = Effect.fn("api.agents.service.completeRun")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const run = yield* agents.completeAgentRunEffect(context, {
    agentRunId: input.agentRunId,
  })

  return serializeRun(run)
})

export const failRunEffect = Effect.fn("api.agents.service.failRun")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
    readonly values: FailAgentRunRequest
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const run = yield* agents.failAgentRunEffect(context, {
    agentRunId: input.agentRunId,
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
  })

  return serializeRun(run)
})

export const cancelRunEffect = Effect.fn("api.agents.service.cancelRun")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
    readonly values: CancelAgentRunRequest
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const run = yield* agents.cancelAgentRunEffect(context, {
    agentRunId: input.agentRunId,
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
  })

  return serializeRun(run)
})

export const recordStepEffect = Effect.fn("api.agents.service.recordStep")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
    readonly values: RecordAgentStepRequest
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const step = yield* agents.recordAgentStepEffect(context, {
    agentRunId: input.agentRunId,
    aiGenerationId: input.values.aiGenerationId,
    approvalRequestId: input.values.approvalRequestId,
    completedAt: parseOptionalDate(input.values.completedAt),
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
    failedAt: parseOptionalDate(input.values.failedAt),
    kind: input.values.kind,
    metadataJson: normalizeOptionalAgentJsonObject(input.values.metadataJson),
    sequence: input.values.sequence,
    startedAt: parseOptionalDate(input.values.startedAt),
    status: input.values.status,
    summary: input.values.summary,
    title: input.values.title,
    toolInvocationId: input.values.toolInvocationId,
  })

  return serializeStep(step)
})

export const recordToolInvocationEffect = Effect.fn("api.agents.service.recordToolInvocation")(
  function* (
    agents: AgentsService,
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RecordAgentToolInvocationRequest
    }
  ) {
    const context = yield* createAgentContextEffect(actor)
    const toolInvocation = yield* agents.recordAgentToolInvocationEffect(context, {
      agentRunId: input.agentRunId,
      aiGenerationId: input.values.aiGenerationId,
      approvalRequired: input.values.approvalRequired,
      canceledAt: parseOptionalDate(input.values.canceledAt),
      completedAt: parseOptionalDate(input.values.completedAt),
      deniedAt: parseOptionalDate(input.values.deniedAt),
      errorCode: input.values.errorCode,
      errorMessage: input.values.errorMessage,
      failedAt: parseOptionalDate(input.values.failedAt),
      input: input.values.input,
      inputHash: input.values.inputHash,
      output: input.values.output,
      outputHash: input.values.outputHash,
      redactedInputJson: normalizeOptionalAgentJsonObject(input.values.redactedInputJson),
      redactedOutputJson: normalizeOptionalAgentJsonObject(input.values.redactedOutputJson),
      startedAt: parseOptionalDate(input.values.startedAt),
      status: input.values.status,
      toolCallId: input.values.toolCallId,
      toolId: input.values.toolId,
      toolName: input.values.toolName,
    })

    return serializeToolInvocation(toolInvocation)
  }
)

export const requestApprovalEffect = Effect.fn("api.agents.service.requestApproval")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
    readonly values: RequestAgentApprovalRequest
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const approval = yield* agents.requestAgentApprovalEffect(context, {
    agentRunId: input.agentRunId,
    expiresAt: parseOptionalDate(input.values.expiresAt),
    metadataJson: normalizeOptionalAgentJsonObject(input.values.metadataJson),
    reason: input.values.reason,
    toolInvocationId: input.values.toolInvocationId,
  })

  return serializeApproval(approval)
})

export const requestToolApprovalEffect = Effect.fn("api.agents.service.requestToolApproval")(
  function* (
    agents: AgentsService,
    actor: ApiActorContext,
    input: {
      readonly agentRunId: string
      readonly values: RequestAgentToolApprovalRequest
    }
  ) {
    const context = yield* createAgentContextEffect(actor)
    const result = yield* agents.requestAgentToolApprovalEffect(context, {
      agentRunId: input.agentRunId,
      aiGenerationId: input.values.aiGenerationId,
      expiresAt: parseOptionalDate(input.values.expiresAt),
      input: input.values.input,
      inputHash: input.values.inputHash,
      metadataJson: normalizeOptionalAgentJsonObject(input.values.metadataJson),
      reason: input.values.reason,
      redactedInputJson: normalizeOptionalAgentJsonObject(input.values.redactedInputJson),
      toolCallId: input.values.toolCallId,
      toolId: input.values.toolId,
      toolName: input.values.toolName,
    })

    return {
      approval: serializeApproval(result.approval),
      toolInvocation: serializeToolInvocation(result.toolInvocation),
    }
  }
)

export const resolveApprovalEffect = Effect.fn("api.agents.service.resolveApproval")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly approvalRequestId: string
    readonly values: ResolveAgentApprovalRequest
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const approval = yield* agents.resolveAgentApprovalEffect(context, {
    approvalRequestId: input.approvalRequestId,
    resolvedByUserId: input.values.resolvedByUserId,
    status: input.values.status,
  })

  return serializeApproval(approval)
})

export const recordArtifactEffect = Effect.fn("api.agents.service.recordArtifact")(function* (
  agents: AgentsService,
  actor: ApiActorContext,
  input: {
    readonly agentRunId: string
    readonly values: RecordAgentArtifactRequest
  }
) {
  const context = yield* createAgentContextEffect(actor)
  const artifact = yield* agents.recordAgentArtifactEffect(context, {
    agentRunId: input.agentRunId,
    artifactType: input.values.artifactType,
    chatMessageId: input.values.chatMessageId,
    documentId: input.values.documentId,
    label: input.values.label,
    metadataJson: normalizeOptionalAgentJsonObject(input.values.metadataJson),
    resourceId: input.values.resourceId,
    resourceType: input.values.resourceType,
    storageObjectId: input.values.storageObjectId,
  })

  return serializeArtifact(artifact)
})
