import type {
  AgentApprovalRequestRecord,
  AgentArtifactRecord,
  AgentChatLinkRecord,
  AgentChatMessageLinkRecord,
  AgentChatStreamLinkRecord,
  AgentPermissionSnapshotRecord,
  AgentProfileRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentToolInvocationRecord,
  CreateAgentApprovalRequestRecordInput,
  CreateAgentArtifactRecordInput,
  CreateAgentPermissionSnapshotRecordInput,
  CreateAgentProfileRecordInput,
  CreateAgentRunRecordInput,
  CreateAgentRunStepRecordInput,
  CreateAgentToolInvocationRecordInput,
} from "../../repository/index.js"
import { agentsTestDate } from "../types.js"

export function buildCreateAgentProfileRecordInput(
  overrides: Partial<CreateAgentProfileRecordInput> = {}
): CreateAgentProfileRecordInput {
  return {
    defaultModelProfile: "fast",
    description: "Test agent profile.",
    id: "agent_profile_test",
    name: "Test Agent",
    organizationId: "org_agents_test",
    slug: "test-agent",
    ...overrides,
  }
}

export function buildAgentProfileRecord(
  overrides: Partial<AgentProfileRecord> = {}
): AgentProfileRecord {
  const input = buildCreateAgentProfileRecordInput(
    overrides as Partial<CreateAgentProfileRecordInput>
  )

  return {
    createdAt: agentsTestDate,
    defaultModelProfile: input.defaultModelProfile,
    description: input.description ?? null,
    id: input.id,
    instructionsVersion: input.instructionsVersion ?? null,
    metadataJson: input.metadataJson ?? null,
    name: input.name,
    organizationId: input.organizationId ?? null,
    slug: input.slug,
    status: "active",
    updatedAt: agentsTestDate,
    ...overrides,
  }
}

export function buildCreateAgentRunRecordInput(
  overrides: Partial<CreateAgentRunRecordInput> = {}
): CreateAgentRunRecordInput {
  return {
    allowedToolIdsJson: ["test.tool"],
    id: "agent_run_test",
    initiatingActorId: "user_agents_test",
    initiatingActorType: "user",
    modelProfile: "fast",
    objective: "Run the test agent scenario.",
    organizationId: "org_agents_test",
    origin: "api",
    startedAt: agentsTestDate,
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentRunRecord(overrides: Partial<AgentRunRecord> = {}): AgentRunRecord {
  const input = buildCreateAgentRunRecordInput(overrides as Partial<CreateAgentRunRecordInput>)

  return {
    agentProfileId: input.agentProfileId ?? null,
    allowedToolIdsJson: input.allowedToolIdsJson,
    budgetJson: input.budgetJson ?? null,
    canceledAt: null,
    chatId: input.chatId ?? null,
    chatStreamId: input.chatStreamId ?? null,
    completedAt: null,
    correlationId: input.correlationId ?? null,
    createdAt: agentsTestDate,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: input.id,
    idempotencyKey: input.idempotencyKey ?? null,
    initiatingActorId: input.initiatingActorId ?? null,
    initiatingActorType: input.initiatingActorType,
    modelProfile: input.modelProfile,
    objective: input.objective,
    organizationId: input.organizationId,
    origin: input.origin,
    policyJson: input.policyJson ?? null,
    requestId: input.requestId ?? null,
    startedAt: input.startedAt,
    status: "running",
    triggerMessageId: input.triggerMessageId ?? null,
    updatedAt: agentsTestDate,
    workflowRunId: input.workflowRunId ?? null,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateAgentPermissionSnapshotRecordInput(
  overrides: Partial<CreateAgentPermissionSnapshotRecordInput> = {}
): CreateAgentPermissionSnapshotRecordInput {
  return {
    actorId: "user_agents_test",
    actorType: "user",
    agentRunId: "agent_run_test",
    allowedToolIdsJson: ["test.tool"],
    id: "agent_perm_test",
    organizationId: "org_agents_test",
    permissionsJson: ["test:write"],
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentPermissionSnapshotRecord(
  overrides: Partial<AgentPermissionSnapshotRecord> = {}
): AgentPermissionSnapshotRecord {
  const input = buildCreateAgentPermissionSnapshotRecordInput(
    overrides as Partial<CreateAgentPermissionSnapshotRecordInput>
  )

  return {
    actorId: input.actorId ?? null,
    actorType: input.actorType,
    agentRunId: input.agentRunId,
    allowedToolIdsJson: input.allowedToolIdsJson,
    approvalPolicyJson: input.approvalPolicyJson ?? null,
    budgetJson: input.budgetJson ?? null,
    createdAt: agentsTestDate,
    id: input.id,
    organizationId: input.organizationId,
    permissionsJson: input.permissionsJson,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateAgentRunStepRecordInput(
  overrides: Partial<CreateAgentRunStepRecordInput> = {}
): CreateAgentRunStepRecordInput {
  return {
    agentRunId: "agent_run_test",
    completedAt: agentsTestDate,
    id: "agent_step_test",
    kind: "system",
    organizationId: "org_agents_test",
    sequence: 1,
    startedAt: agentsTestDate,
    status: "completed",
    title: "Test step",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentRunStepRecord(
  overrides: Partial<AgentRunStepRecord> = {}
): AgentRunStepRecord {
  const input = buildCreateAgentRunStepRecordInput(
    overrides as Partial<CreateAgentRunStepRecordInput>
  )

  return {
    agentRunId: input.agentRunId,
    aiGenerationId: input.aiGenerationId ?? null,
    approvalRequestId: input.approvalRequestId ?? null,
    completedAt: input.completedAt ?? null,
    createdAt: agentsTestDate,
    errorCode: input.errorCode ?? null,
    errorMessage: input.errorMessage ?? null,
    failedAt: input.failedAt ?? null,
    id: input.id,
    kind: input.kind,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    sequence: input.sequence,
    startedAt: input.startedAt ?? null,
    status: input.status,
    summary: input.summary ?? null,
    title: input.title,
    toolInvocationId: input.toolInvocationId ?? null,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateAgentToolInvocationRecordInput(
  overrides: Partial<CreateAgentToolInvocationRecordInput> = {}
): CreateAgentToolInvocationRecordInput {
  return {
    agentRunId: "agent_run_test",
    approvalRequired: false,
    completedAt: agentsTestDate,
    id: "agent_tool_test",
    organizationId: "org_agents_test",
    outputHash: "sha256:tool-output",
    startedAt: agentsTestDate,
    status: "completed",
    toolId: "test.tool",
    toolName: "test_tool",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentToolInvocationRecord(
  overrides: Partial<AgentToolInvocationRecord> = {}
): AgentToolInvocationRecord {
  const input = buildCreateAgentToolInvocationRecordInput(
    overrides as Partial<CreateAgentToolInvocationRecordInput>
  )

  return {
    agentRunId: input.agentRunId,
    aiGenerationId: input.aiGenerationId ?? null,
    approvalRequired: input.approvalRequired,
    canceledAt: input.canceledAt ?? null,
    completedAt: input.completedAt ?? null,
    createdAt: agentsTestDate,
    deniedAt: input.deniedAt ?? null,
    errorCode: input.errorCode ?? null,
    errorMessage: input.errorMessage ?? null,
    failedAt: input.failedAt ?? null,
    id: input.id,
    inputHash: input.inputHash ?? null,
    organizationId: input.organizationId,
    outputHash: input.outputHash ?? null,
    redactedInputJson: input.redactedInputJson ?? null,
    redactedOutputJson: input.redactedOutputJson ?? null,
    startedAt: input.startedAt ?? null,
    status: input.status,
    toolCallId: input.toolCallId ?? null,
    toolId: input.toolId,
    toolName: input.toolName,
    updatedAt: agentsTestDate,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateAgentApprovalRequestRecordInput(
  overrides: Partial<CreateAgentApprovalRequestRecordInput> = {}
): CreateAgentApprovalRequestRecordInput {
  return {
    agentRunId: "agent_run_test",
    createdAt: agentsTestDate,
    id: "agent_approval_test",
    organizationId: "org_agents_test",
    reason: "Approve the test tool.",
    requestedByActorId: "user_agents_test",
    requestedByActorType: "user",
    toolInvocationId: "agent_tool_test",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentApprovalRequestRecord(
  overrides: Partial<AgentApprovalRequestRecord> = {}
): AgentApprovalRequestRecord {
  const input = buildCreateAgentApprovalRequestRecordInput(
    overrides as Partial<CreateAgentApprovalRequestRecordInput>
  )

  return {
    agentRunId: input.agentRunId,
    createdAt: input.createdAt ?? agentsTestDate,
    expiresAt: input.expiresAt ?? null,
    id: input.id,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    reason: input.reason,
    requestedByActorId: input.requestedByActorId ?? null,
    requestedByActorType: input.requestedByActorType,
    resolvedAt: null,
    resolvedByUserId: null,
    status: "pending",
    toolInvocationId: input.toolInvocationId ?? null,
    updatedAt: agentsTestDate,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateAgentArtifactRecordInput(
  overrides: Partial<CreateAgentArtifactRecordInput> = {}
): CreateAgentArtifactRecordInput {
  return {
    agentRunId: "agent_run_test",
    artifactType: "test_artifact",
    id: "agent_artifact_test",
    label: "Test artifact",
    organizationId: "org_agents_test",
    resourceId: "resource_agents_test",
    resourceType: "test_resource",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentArtifactRecord(
  overrides: Partial<AgentArtifactRecord> = {}
): AgentArtifactRecord {
  const input = buildCreateAgentArtifactRecordInput(
    overrides as Partial<CreateAgentArtifactRecordInput>
  )

  return {
    agentRunId: input.agentRunId,
    artifactType: input.artifactType,
    chatMessageId: input.chatMessageId ?? null,
    createdAt: agentsTestDate,
    documentId: input.documentId ?? null,
    id: input.id,
    label: input.label ?? null,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    storageObjectId: input.storageObjectId ?? null,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildAgentChatLinkRecord(
  overrides: Partial<AgentChatLinkRecord> = {}
): AgentChatLinkRecord {
  return {
    id: "chat_agents_test",
    organizationId: "org_agents_test",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentChatMessageLinkRecord(
  overrides: Partial<AgentChatMessageLinkRecord> = {}
): AgentChatMessageLinkRecord {
  return {
    chatId: "chat_agents_test",
    id: "chatmsg_agents_test",
    organizationId: "org_agents_test",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}

export function buildAgentChatStreamLinkRecord(
  overrides: Partial<AgentChatStreamLinkRecord> = {}
): AgentChatStreamLinkRecord {
  return {
    chatId: "chat_agents_test",
    id: "chatstream_agents_test",
    organizationId: "org_agents_test",
    workspaceId: "workspace_agents_test",
    ...overrides,
  }
}
