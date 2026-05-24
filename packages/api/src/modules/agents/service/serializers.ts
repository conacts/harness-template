import type {
  AgentApprovalRequestRecord,
  AgentArtifactRecord,
  AgentPermissionSnapshotRecord,
  AgentProfileRecord,
  AgentRunEventRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentToolInvocationRecord,
  StartAgentRunResult,
} from "@repo/agents"

import type {
  AgentApprovalRequestResponse,
  AgentArtifactResponse,
  AgentPermissionSnapshotResponse,
  AgentProfileResponse,
  AgentRunEventResponse,
  AgentRunResponse,
  AgentRunStepResponse,
  AgentToolInvocationResponse,
  StartAgentRunResponse,
} from "../schemas.js"

export function serializeStartRunResult(result: StartAgentRunResult): StartAgentRunResponse {
  return {
    permissionSnapshot: serializePermissionSnapshot(result.permissionSnapshot),
    run: serializeRun(result.run),
  }
}

export function serializeProfile(profile: AgentProfileRecord): AgentProfileResponse {
  return {
    createdAt: profile.createdAt.toISOString(),
    defaultModelProfile: profile.defaultModelProfile,
    description: profile.description,
    id: profile.id,
    instructionsVersion: profile.instructionsVersion,
    metadataJson: cloneOptionalJsonObject(profile.metadataJson),
    name: profile.name,
    organizationId: profile.organizationId,
    slug: profile.slug,
    status: profile.status,
    updatedAt: profile.updatedAt.toISOString(),
  }
}

export function serializeRun(run: AgentRunRecord): AgentRunResponse {
  return {
    agentProfileId: run.agentProfileId,
    allowedToolIdsJson: [...run.allowedToolIdsJson],
    budgetJson: cloneOptionalJsonObject(run.budgetJson),
    canceledAt: run.canceledAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
    chatId: run.chatId,
    chatStreamId: run.chatStreamId,
    correlationId: run.correlationId,
    createdAt: run.createdAt.toISOString(),
    errorCode: run.errorCode,
    errorMessage: run.errorMessage,
    failedAt: run.failedAt?.toISOString() ?? null,
    id: run.id,
    idempotencyKey: run.idempotencyKey,
    initiatingActor: {
      id: run.initiatingActorId,
      type: run.initiatingActorType,
    },
    modelProfile: run.modelProfile,
    objective: run.objective,
    organizationId: run.organizationId,
    origin: run.origin,
    policyJson: cloneOptionalJsonObject(run.policyJson),
    requestId: run.requestId,
    startedAt: run.startedAt?.toISOString() ?? null,
    status: run.status,
    triggerMessageId: run.triggerMessageId,
    updatedAt: run.updatedAt.toISOString(),
    workflowRunId: run.workflowRunId,
    workspaceId: run.workspaceId,
  }
}

export function serializeRunEvent(event: AgentRunEventRecord): AgentRunEventResponse {
  return {
    agentRunId: event.agentRunId,
    id: event.id,
    kind: event.kind,
    metadataJson: cloneOptionalJsonObject(event.metadataJson ?? null),
    occurredAt: event.occurredAt.toISOString(),
    organizationId: event.organizationId,
    resourceId: event.resourceId,
    resourceType: event.resourceType,
    sequence: event.sequence,
    status: event.status ?? null,
    summary: event.summary ?? null,
    title: event.title ?? null,
    workspaceId: event.workspaceId,
  }
}

function serializePermissionSnapshot(
  snapshot: AgentPermissionSnapshotRecord
): AgentPermissionSnapshotResponse {
  return {
    actor: {
      id: snapshot.actorId,
      type: snapshot.actorType,
    },
    agentRunId: snapshot.agentRunId,
    allowedToolIdsJson: [...snapshot.allowedToolIdsJson],
    approvalPolicyJson: cloneOptionalJsonObject(snapshot.approvalPolicyJson),
    budgetJson: cloneOptionalJsonObject(snapshot.budgetJson),
    createdAt: snapshot.createdAt.toISOString(),
    id: snapshot.id,
    organizationId: snapshot.organizationId,
    permissionsJson: [...snapshot.permissionsJson],
    workspaceId: snapshot.workspaceId,
  }
}

export function serializeStep(step: AgentRunStepRecord): AgentRunStepResponse {
  return {
    agentRunId: step.agentRunId,
    aiGenerationId: step.aiGenerationId,
    approvalRequestId: step.approvalRequestId,
    completedAt: step.completedAt?.toISOString() ?? null,
    createdAt: step.createdAt.toISOString(),
    errorCode: step.errorCode,
    errorMessage: step.errorMessage,
    failedAt: step.failedAt?.toISOString() ?? null,
    id: step.id,
    kind: step.kind,
    metadataJson: cloneOptionalJsonObject(step.metadataJson),
    organizationId: step.organizationId,
    sequence: step.sequence,
    startedAt: step.startedAt?.toISOString() ?? null,
    status: step.status,
    summary: step.summary,
    title: step.title,
    toolInvocationId: step.toolInvocationId,
    workspaceId: step.workspaceId,
  }
}

export function serializeToolInvocation(
  toolInvocation: AgentToolInvocationRecord
): AgentToolInvocationResponse {
  return {
    agentRunId: toolInvocation.agentRunId,
    aiGenerationId: toolInvocation.aiGenerationId,
    approvalRequired: toolInvocation.approvalRequired,
    canceledAt: toolInvocation.canceledAt?.toISOString() ?? null,
    completedAt: toolInvocation.completedAt?.toISOString() ?? null,
    createdAt: toolInvocation.createdAt.toISOString(),
    deniedAt: toolInvocation.deniedAt?.toISOString() ?? null,
    errorCode: toolInvocation.errorCode,
    errorMessage: toolInvocation.errorMessage,
    failedAt: toolInvocation.failedAt?.toISOString() ?? null,
    id: toolInvocation.id,
    inputHash: toolInvocation.inputHash,
    organizationId: toolInvocation.organizationId,
    outputHash: toolInvocation.outputHash,
    redactedInputJson: cloneOptionalJsonObject(toolInvocation.redactedInputJson),
    redactedOutputJson: cloneOptionalJsonObject(toolInvocation.redactedOutputJson),
    startedAt: toolInvocation.startedAt?.toISOString() ?? null,
    status: toolInvocation.status,
    toolCallId: toolInvocation.toolCallId,
    toolId: toolInvocation.toolId,
    toolName: toolInvocation.toolName,
    updatedAt: toolInvocation.updatedAt.toISOString(),
    workspaceId: toolInvocation.workspaceId,
  }
}

export function serializeApproval(
  approval: AgentApprovalRequestRecord
): AgentApprovalRequestResponse {
  return {
    agentRunId: approval.agentRunId,
    createdAt: approval.createdAt.toISOString(),
    expiresAt: approval.expiresAt?.toISOString() ?? null,
    id: approval.id,
    metadataJson: cloneOptionalJsonObject(approval.metadataJson),
    organizationId: approval.organizationId,
    reason: approval.reason,
    requestedByActor: {
      id: approval.requestedByActorId,
      type: approval.requestedByActorType,
    },
    resolvedAt: approval.resolvedAt?.toISOString() ?? null,
    resolvedByUserId: approval.resolvedByUserId,
    status: approval.status,
    toolInvocationId: approval.toolInvocationId,
    updatedAt: approval.updatedAt.toISOString(),
    workspaceId: approval.workspaceId,
  }
}

export function serializeArtifact(artifact: AgentArtifactRecord): AgentArtifactResponse {
  return {
    agentRunId: artifact.agentRunId,
    artifactType: artifact.artifactType,
    chatMessageId: artifact.chatMessageId,
    createdAt: artifact.createdAt.toISOString(),
    documentId: artifact.documentId,
    id: artifact.id,
    label: artifact.label,
    metadataJson: cloneOptionalJsonObject(artifact.metadataJson),
    organizationId: artifact.organizationId,
    resourceId: artifact.resourceId,
    resourceType: artifact.resourceType,
    storageObjectId: artifact.storageObjectId,
    workspaceId: artifact.workspaceId,
  }
}

type AgentJsonResponseObject = NonNullable<AgentProfileResponse["metadataJson"]>

function cloneOptionalJsonObject(
  value: Readonly<Record<string, unknown>> | null
): AgentJsonResponseObject | null {
  return value ? serializeJsonObject(value) : null
}

function serializeJsonObject(value: Readonly<Record<string, unknown>>): AgentJsonResponseObject {
  const serialized: AgentJsonResponseObject = {}

  for (const [key, item] of Object.entries(value)) {
    serialized[key] = serializeJsonValue(item)
  }

  return serialized
}

function serializeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(serializeJsonValue)
  }

  if (isReadonlyRecord(value)) {
    return serializeJsonObject(value)
  }

  return value
}

function isReadonlyRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
