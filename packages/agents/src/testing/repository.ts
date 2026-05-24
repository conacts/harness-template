import { Effect } from "effect"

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
  AgentsRepository,
  AgentToolInvocationRecord,
  CreateAgentApprovalRequestRecordInput,
  CreateAgentArtifactRecordInput,
  CreateAgentPermissionSnapshotRecordInput,
  CreateAgentProfileRecordInput,
  CreateAgentRunRecordInput,
  CreateAgentRunStepRecordInput,
  CreateAgentToolInvocationRecordInput,
  ListAgentRunsRecordInput,
  UpdateAgentApprovalRequestStatusRecordInput,
  UpdateAgentRunStatusRecordInput,
  UpdateAgentToolInvocationStatusRecordInput,
} from "../repository.js"

export type CreateMemoryAgentsRepositoryOptions = {
  readonly approvalRequests?: readonly AgentApprovalRequestRecord[]
  readonly artifacts?: readonly AgentArtifactRecord[]
  readonly chatMessages?: readonly AgentChatMessageLinkRecord[]
  readonly chatStreams?: readonly AgentChatStreamLinkRecord[]
  readonly chats?: readonly AgentChatLinkRecord[]
  readonly now?: () => Date
  readonly permissionSnapshots?: readonly AgentPermissionSnapshotRecord[]
  readonly profiles?: readonly AgentProfileRecord[]
  readonly runs?: readonly AgentRunRecord[]
  readonly steps?: readonly AgentRunStepRecord[]
  readonly toolInvocations?: readonly AgentToolInvocationRecord[]
}

export type MemoryAgentsRepository = AgentsRepository & {
  readonly listApprovalRequests: () => readonly AgentApprovalRequestRecord[]
  readonly listArtifacts: () => readonly AgentArtifactRecord[]
  readonly listPermissionSnapshots: () => readonly AgentPermissionSnapshotRecord[]
  readonly listProfiles: () => readonly AgentProfileRecord[]
  readonly listRuns: () => readonly AgentRunRecord[]
  readonly listSteps: () => readonly AgentRunStepRecord[]
  readonly listToolInvocations: () => readonly AgentToolInvocationRecord[]
}

const agentsTestDate = new Date("2026-01-01T00:00:00.000Z")

export function createMemoryAgentsRepository(
  options: CreateMemoryAgentsRepositoryOptions = {}
): MemoryAgentsRepository {
  const now = options.now ?? (() => agentsTestDate)
  const profiles = createRecordMap(options.profiles ?? [])
  const runs = createRecordMap(options.runs ?? [])
  const permissionSnapshots = createRecordMap(options.permissionSnapshots ?? [])
  const steps = createRecordMap(options.steps ?? [])
  const toolInvocations = createRecordMap(options.toolInvocations ?? [])
  const approvalRequests = createRecordMap(options.approvalRequests ?? [])
  const artifacts = createRecordMap(options.artifacts ?? [])
  const chats = createRecordMap(options.chats ?? [])
  const chatMessages = createRecordMap(options.chatMessages ?? [])
  const chatStreams = createRecordMap(options.chatStreams ?? [])

  return {
    createAgentApprovalRequestEffect: (input) =>
      Effect.sync(() => {
        const record = createApprovalRequestRecord(input, now())

        approvalRequests.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createAgentArtifactEffect: (input) =>
      Effect.sync(() => {
        const record = createArtifactRecord(input, now())

        artifacts.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createAgentPermissionSnapshotEffect: (input) =>
      Effect.sync(() => {
        const record = createPermissionSnapshotRecord(input, now())

        permissionSnapshots.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createAgentProfileEffect: (input) =>
      Effect.sync(() => {
        const record = createProfileRecord(input, now())

        profiles.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createAgentRunEffect: (input) =>
      Effect.sync(() => {
        const record = createRunRecord(input, now())

        runs.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createAgentRunStepEffect: (input) =>
      Effect.sync(() => {
        const record = createStepRecord(input, now())

        steps.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createAgentToolInvocationEffect: (input) =>
      Effect.sync(() => {
        const record = createToolInvocationRecord(input, now())

        toolInvocations.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    findAgentApprovalRequestByIdEffect: (input) =>
      Effect.sync(() =>
        findByOrganization(approvalRequests, input.approvalRequestId, input.organizationId)
      ),
    findAgentPermissionSnapshotByRunIdEffect: (input) =>
      Effect.sync(
        () =>
          [...permissionSnapshots.values()]
            .filter(
              (record) =>
                record.agentRunId === input.agentRunId &&
                record.organizationId === input.organizationId
            )
            .sort(sortPermissionSnapshotsDescending)
            .map(cloneRecord)[0] ?? null
      ),
    findAgentProfileByIdEffect: (input) =>
      Effect.sync(() => findByOrganization(profiles, input.agentProfileId, input.organizationId)),
    findAgentRunByIdEffect: (input) =>
      Effect.sync(() => findByOrganization(runs, input.agentRunId, input.organizationId)),
    findAgentToolInvocationByIdEffect: (input) =>
      Effect.sync(() =>
        findByOrganization(toolInvocations, input.toolInvocationId, input.organizationId)
      ),
    findAgentToolInvocationByToolCallIdEffect: (input) =>
      Effect.sync(
        () =>
          [...toolInvocations.values()]
            .filter(
              (record) =>
                record.agentRunId === input.agentRunId &&
                record.organizationId === input.organizationId &&
                record.toolCallId === input.toolCallId
            )
            .map(cloneRecord)[0] ?? null
      ),
    findMaxAgentRunStepSequenceEffect: (input) =>
      Effect.sync(() => {
        const sequences = [...steps.values()]
          .filter(
            (record) =>
              record.agentRunId === input.agentRunId &&
              record.organizationId === input.organizationId
          )
          .map((record) => record.sequence)

        return sequences.length > 0 ? Math.max(...sequences) : null
      }),
    findLatestAgentApprovalRequestByToolInvocationIdEffect: (input) =>
      Effect.sync(
        () =>
          [...approvalRequests.values()]
            .filter(
              (record) =>
                record.organizationId === input.organizationId &&
                record.toolInvocationId === input.toolInvocationId
            )
            .sort(sortApprovalRequestsDescending)
            .map(cloneRecord)[0] ?? null
      ),
    findChatByIdEffect: (input) =>
      Effect.sync(() => cloneNullable(chats.get(input.chatId) ?? null)),
    findChatMessageByIdEffect: (input) =>
      Effect.sync(() => cloneNullable(chatMessages.get(input.chatMessageId) ?? null)),
    findChatStreamByIdEffect: (input) =>
      Effect.sync(() => cloneNullable(chatStreams.get(input.chatStreamId) ?? null)),
    listAgentRunsEffect: (input) =>
      Effect.sync(() =>
        [...runs.values()]
          .filter((record) => matchesRunListInput(record, input))
          .sort(sortRunsDescending)
          .slice(0, input.limit)
          .map(cloneRecord)
      ),
    listAgentRunArtifactsEffect: (input) =>
      Effect.sync(() =>
        [...artifacts.values()]
          .filter((record) => matchesRunChildInput(record, input))
          .sort(sortCreatedAscending)
          .map(cloneRecord)
      ),
    listAgentRunStepsEffect: (input) =>
      Effect.sync(() =>
        [...steps.values()]
          .filter((record) => matchesRunChildInput(record, input))
          .sort(sortStepsAscending)
          .map(cloneRecord)
      ),
    listAgentRunToolInvocationsEffect: (input) =>
      Effect.sync(() =>
        [...toolInvocations.values()]
          .filter((record) => matchesRunChildInput(record, input))
          .sort(sortCreatedAscending)
          .map(cloneRecord)
      ),
    listApprovalRequests: () => [...approvalRequests.values()].map(cloneRecord),
    listArtifacts: () => [...artifacts.values()].map(cloneRecord),
    listPermissionSnapshots: () => [...permissionSnapshots.values()].map(cloneRecord),
    listProfiles: () => [...profiles.values()].map(cloneRecord),
    listRuns: () => [...runs.values()].map(cloneRecord),
    listSteps: () => [...steps.values()].map(cloneRecord),
    listToolInvocations: () => [...toolInvocations.values()].map(cloneRecord),
    updateAgentApprovalRequestStatusEffect: (input) =>
      Effect.sync(() => {
        const record = updateApprovalRequestRecord(approvalRequests, input, now())

        return cloneNullable(record)
      }),
    updateAgentRunStatusEffect: (input) =>
      Effect.sync(() => {
        const record = updateRunRecord(runs, input, now())

        return cloneNullable(record)
      }),
    updateAgentToolInvocationStatusEffect: (input) =>
      Effect.sync(() => {
        const record = updateToolInvocationRecord(toolInvocations, input, now())

        return cloneNullable(record)
      }),
  }
}

function createProfileRecord(input: CreateAgentProfileRecordInput, now: Date): AgentProfileRecord {
  return {
    createdAt: now,
    defaultModelProfile: input.defaultModelProfile,
    description: input.description ?? null,
    id: input.id,
    instructionsVersion: input.instructionsVersion ?? null,
    metadataJson: input.metadataJson ?? null,
    name: input.name,
    organizationId: input.organizationId ?? null,
    slug: input.slug,
    status: "active",
    updatedAt: now,
  }
}

function createRunRecord(input: CreateAgentRunRecordInput, now: Date): AgentRunRecord {
  return {
    agentProfileId: input.agentProfileId ?? null,
    allowedToolIdsJson: input.allowedToolIdsJson,
    budgetJson: input.budgetJson ?? null,
    canceledAt: null,
    completedAt: null,
    chatId: input.chatId ?? null,
    chatStreamId: input.chatStreamId ?? null,
    correlationId: input.correlationId ?? null,
    createdAt: now,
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
    updatedAt: now,
    workflowRunId: input.workflowRunId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function createPermissionSnapshotRecord(
  input: CreateAgentPermissionSnapshotRecordInput,
  now: Date
): AgentPermissionSnapshotRecord {
  return {
    actorId: input.actorId ?? null,
    actorType: input.actorType,
    agentRunId: input.agentRunId,
    allowedToolIdsJson: input.allowedToolIdsJson,
    approvalPolicyJson: input.approvalPolicyJson ?? null,
    budgetJson: input.budgetJson ?? null,
    createdAt: now,
    id: input.id,
    organizationId: input.organizationId,
    permissionsJson: input.permissionsJson,
    workspaceId: input.workspaceId ?? null,
  }
}

function createStepRecord(input: CreateAgentRunStepRecordInput, now: Date): AgentRunStepRecord {
  return {
    agentRunId: input.agentRunId,
    aiGenerationId: input.aiGenerationId ?? null,
    approvalRequestId: input.approvalRequestId ?? null,
    completedAt: input.completedAt ?? null,
    createdAt: now,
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
  }
}

function createToolInvocationRecord(
  input: CreateAgentToolInvocationRecordInput,
  now: Date
): AgentToolInvocationRecord {
  return {
    agentRunId: input.agentRunId,
    aiGenerationId: input.aiGenerationId ?? null,
    approvalRequired: input.approvalRequired,
    canceledAt: input.canceledAt ?? null,
    completedAt: input.completedAt ?? null,
    createdAt: now,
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
    updatedAt: now,
    workspaceId: input.workspaceId ?? null,
  }
}

function createApprovalRequestRecord(
  input: CreateAgentApprovalRequestRecordInput,
  now: Date
): AgentApprovalRequestRecord {
  return {
    agentRunId: input.agentRunId,
    createdAt: input.createdAt ?? now,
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
    updatedAt: now,
    workspaceId: input.workspaceId ?? null,
  }
}

function createArtifactRecord(
  input: CreateAgentArtifactRecordInput,
  now: Date
): AgentArtifactRecord {
  return {
    agentRunId: input.agentRunId,
    artifactType: input.artifactType,
    chatMessageId: input.chatMessageId ?? null,
    createdAt: now,
    documentId: input.documentId ?? null,
    id: input.id,
    label: input.label ?? null,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    storageObjectId: input.storageObjectId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function updateRunRecord(
  records: Map<string, AgentRunRecord>,
  input: UpdateAgentRunStatusRecordInput,
  now: Date
): AgentRunRecord | null {
  const existing = findByOrganization(records, input.agentRunId, input.organizationId)

  if (!existing) {
    return null
  }

  const record = {
    ...existing,
    ...input.values,
    updatedAt: now,
  }

  records.set(record.id, cloneRecord(record))

  return record
}

function updateToolInvocationRecord(
  records: Map<string, AgentToolInvocationRecord>,
  input: UpdateAgentToolInvocationStatusRecordInput,
  now: Date
): AgentToolInvocationRecord | null {
  const existing = findByOrganization(records, input.toolInvocationId, input.organizationId)

  if (!existing) {
    return null
  }

  const record = {
    ...existing,
    ...input.values,
    updatedAt: now,
  }

  records.set(record.id, cloneRecord(record))

  return record
}

function updateApprovalRequestRecord(
  records: Map<string, AgentApprovalRequestRecord>,
  input: UpdateAgentApprovalRequestStatusRecordInput,
  now: Date
): AgentApprovalRequestRecord | null {
  const existing = findByOrganization(records, input.approvalRequestId, input.organizationId)

  if (!existing) {
    return null
  }

  const record = {
    ...existing,
    ...input.values,
    updatedAt: now,
  }

  records.set(record.id, cloneRecord(record))

  return record
}

function findByOrganization<
  T extends { readonly id: string; readonly organizationId: string | null },
>(records: Map<string, T>, id: string, organizationId: string): T | null {
  const record = records.get(id)

  if (!record || record.organizationId !== organizationId) {
    return null
  }

  return cloneRecord(record)
}

function matchesRunListInput(record: AgentRunRecord, input: ListAgentRunsRecordInput): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (input.status && record.status !== input.status) {
    return false
  }

  if (input.workspaceId !== undefined && record.workspaceId !== input.workspaceId) {
    return false
  }

  return true
}

function matchesRunChildInput(
  record: { readonly agentRunId: string; readonly organizationId: string },
  input: { readonly agentRunId: string; readonly organizationId: string }
): boolean {
  return record.agentRunId === input.agentRunId && record.organizationId === input.organizationId
}

function sortRunsDescending(left: AgentRunRecord, right: AgentRunRecord): number {
  const createdAtDelta = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDelta !== 0) {
    return createdAtDelta
  }

  return right.id.localeCompare(left.id)
}

function sortCreatedAscending<T extends { readonly createdAt: Date; readonly id: string }>(
  left: T,
  right: T
): number {
  const createdAtDelta = left.createdAt.getTime() - right.createdAt.getTime()

  if (createdAtDelta !== 0) {
    return createdAtDelta
  }

  return left.id.localeCompare(right.id)
}

function sortStepsAscending(left: AgentRunStepRecord, right: AgentRunStepRecord): number {
  const sequenceDelta = left.sequence - right.sequence

  if (sequenceDelta !== 0) {
    return sequenceDelta
  }

  return left.id.localeCompare(right.id)
}

function sortPermissionSnapshotsDescending(
  left: AgentPermissionSnapshotRecord,
  right: AgentPermissionSnapshotRecord
): number {
  const createdAtDelta = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDelta !== 0) {
    return createdAtDelta
  }

  return right.id.localeCompare(left.id)
}

function sortApprovalRequestsDescending(
  left: AgentApprovalRequestRecord,
  right: AgentApprovalRequestRecord
): number {
  const createdAtDelta = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDelta !== 0) {
    return createdAtDelta
  }

  return right.id.localeCompare(left.id)
}

function createRecordMap<T extends { readonly id: string }>(records: readonly T[]): Map<string, T> {
  return new Map(records.map((record) => [record.id, cloneRecord(record)]))
}

function cloneNullable<T>(record: T | null): T | null {
  if (!record) {
    return null
  }

  return cloneRecord(record)
}

function cloneRecord<T>(record: T): T {
  return structuredClone(record)
}
