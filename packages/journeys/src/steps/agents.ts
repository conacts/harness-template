import type {
  CreateAgentProfileRequest,
  CancelAgentRunRequest,
  FailAgentRunRequest,
  JourneyApiClient,
  ListAgentRunsQuery,
  RecordAgentArtifactRequest,
  RecordAgentStepRequest,
  RecordAgentToolInvocationRequest,
  RequestAgentApprovalRequest,
  ResolveAgentApprovalRequest,
  StartAgentRunRequest,
} from "../api-client.js"
import { Effect } from "effect"

import {
  decodeRecordEffect,
  readNumberFieldEffect,
  readNullableStringFieldEffect,
  readRecordArrayFieldEffect,
  readRecordFieldEffect,
  readStringArrayFieldEffect,
  readStringFieldEffect,
  type JsonRecord,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type AgentProfileJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly slug: string
}

export type AgentRunJourneyStep = {
  readonly allowedToolIds: string[]
  readonly chatId: string | null
  readonly id: string
  readonly organizationId: string
  readonly status: string
  readonly triggerMessageId: string | null
  readonly workspaceId: string | null
}

export type AgentRunListJourneyStep = {
  readonly nextCursor: string | null
  readonly runs: AgentRunJourneyStep[]
  readonly total: number
}

export type AgentRunStepJourneyStep = {
  readonly agentRunId: string
  readonly id: string
  readonly kind: string
  readonly status: string
  readonly toolInvocationId: string | null
}

export type AgentToolInvocationJourneyStep = {
  readonly agentRunId: string
  readonly id: string
  readonly status: string
  readonly toolId: string
}

export type AgentArtifactJourneyStep = {
  readonly agentRunId: string
  readonly artifactType: string
  readonly id: string
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId: string | null
}

export type AgentApprovalJourneyStep = {
  readonly agentRunId: string
  readonly id: string
  readonly status: string
}

export async function createAgentProfileStep(
  api: JourneyApiClient,
  input: CreateAgentProfileRequest
): Promise<AgentProfileJourneyStep> {
  const profile = await api.createAgentProfile(input)

  return Effect.runPromise(parseAgentProfileEffect(profile))
}

export async function startAgentRunStep(
  api: JourneyApiClient,
  input: StartAgentRunRequest
): Promise<AgentRunJourneyStep> {
  const response = await api.startAgentRun(input)

  return Effect.runPromise(parseStartedAgentRunEffect(response))
}

export async function getAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string }
): Promise<AgentRunJourneyStep> {
  const run = await api.getAgentRun(input)

  return Effect.runPromise(parseAgentRunResponseEffect(run, "getAgentRun response", "agentRun"))
}

export async function listAgentRunsStep(
  api: JourneyApiClient,
  query: ListAgentRunsQuery = {}
): Promise<AgentRunListJourneyStep> {
  const response = await api.listAgentRuns(query)

  return Effect.runPromise(parseAgentRunListEffect(response))
}

export async function recordAgentStepStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RecordAgentStepRequest }
): Promise<AgentRunStepJourneyStep> {
  const step = await api.recordAgentStep({ agentRunId: input.agentRunId }, input.values)

  return Effect.runPromise(parseAgentRunStepEffect(step))
}

export async function recordAgentToolInvocationStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RecordAgentToolInvocationRequest }
): Promise<AgentToolInvocationJourneyStep> {
  const invocation = await api.recordAgentToolInvocation(
    { agentRunId: input.agentRunId },
    input.values
  )

  return Effect.runPromise(parseAgentToolInvocationEffect(invocation))
}

export async function recordAgentArtifactStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RecordAgentArtifactRequest }
): Promise<AgentArtifactJourneyStep> {
  const artifact = await api.recordAgentArtifact({ agentRunId: input.agentRunId }, input.values)

  return Effect.runPromise(parseAgentArtifactEffect(artifact))
}

export async function requestAgentApprovalStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RequestAgentApprovalRequest }
): Promise<AgentApprovalJourneyStep> {
  const approval = await api.requestAgentApproval({ agentRunId: input.agentRunId }, input.values)

  return Effect.runPromise(parseApprovalResponseEffect(approval, "requestAgentApproval response"))
}

export async function resolveAgentApprovalStep(
  api: JourneyApiClient,
  input: { readonly approvalRequestId: string; readonly values: ResolveAgentApprovalRequest }
): Promise<AgentApprovalJourneyStep> {
  const approval = await api.resolveAgentApproval(
    { approvalRequestId: input.approvalRequestId },
    input.values
  )

  return Effect.runPromise(parseApprovalResponseEffect(approval, "resolveAgentApproval response"))
}

export async function completeAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string }
): Promise<AgentRunJourneyStep> {
  const run = await api.completeAgentRun(input)

  return Effect.runPromise(
    parseAgentRunResponseEffect(run, "completeAgentRun response", "agentRun")
  )
}

export async function failAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: FailAgentRunRequest }
): Promise<AgentRunJourneyStep> {
  const run = await api.failAgentRun({ agentRunId: input.agentRunId }, input.values)

  return Effect.runPromise(parseAgentRunResponseEffect(run, "failAgentRun response", "agentRun"))
}

export async function cancelAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: CancelAgentRunRequest }
): Promise<AgentRunJourneyStep> {
  const run = await api.cancelAgentRun({ agentRunId: input.agentRunId }, input.values)

  return Effect.runPromise(parseAgentRunResponseEffect(run, "cancelAgentRun response", "agentRun"))
}

function parseAgentProfileEffect(
  value: unknown
): Effect.Effect<AgentProfileJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const profile = yield* decodeRecordEffect(value, "createAgentProfile response")

    return {
      id: yield* readStringFieldEffect(profile, "id", "agentProfile"),
      organizationId: yield* readStringFieldEffect(profile, "organizationId", "agentProfile"),
      slug: yield* readStringFieldEffect(profile, "slug", "agentProfile"),
    }
  })
}

function parseStartedAgentRunEffect(
  value: unknown
): Effect.Effect<AgentRunJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "startAgentRun response")
    const run = yield* readRecordFieldEffect(response, "run", "startAgentRun")

    return yield* decodeAgentRunRecordEffect(run, "agentRun")
  })
}

function parseAgentRunResponseEffect(
  value: unknown,
  responseLabel: string,
  runLabel: string
): Effect.Effect<AgentRunJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const run = yield* decodeRecordEffect(value, responseLabel)

    return yield* decodeAgentRunRecordEffect(run, runLabel)
  })
}

function parseAgentRunListEffect(
  value: unknown
): Effect.Effect<AgentRunListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listAgentRuns response")
    const runRecords = yield* readRecordArrayFieldEffect(response, "runs", "agentRunList")
    const runs = yield* Effect.all(
      runRecords.map((run) => decodeAgentRunRecordEffect(run, "agentRunList.run"))
    )

    return {
      nextCursor: yield* readNullableStringFieldEffect(response, "nextCursor", "agentRunList"),
      runs,
      total: yield* readNumberFieldEffect(response, "total", "agentRunList"),
    }
  })
}

function parseAgentRunStepEffect(
  value: unknown
): Effect.Effect<AgentRunStepJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const step = yield* decodeRecordEffect(value, "recordAgentStep response")

    return {
      agentRunId: yield* readStringFieldEffect(step, "agentRunId", "agentRunStep"),
      id: yield* readStringFieldEffect(step, "id", "agentRunStep"),
      kind: yield* readStringFieldEffect(step, "kind", "agentRunStep"),
      status: yield* readStringFieldEffect(step, "status", "agentRunStep"),
      toolInvocationId: yield* readNullableStringFieldEffect(
        step,
        "toolInvocationId",
        "agentRunStep"
      ),
    }
  })
}

function parseAgentToolInvocationEffect(
  value: unknown
): Effect.Effect<AgentToolInvocationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const invocation = yield* decodeRecordEffect(value, "recordAgentToolInvocation response")

    return {
      agentRunId: yield* readStringFieldEffect(invocation, "agentRunId", "agentToolInvocation"),
      id: yield* readStringFieldEffect(invocation, "id", "agentToolInvocation"),
      status: yield* readStringFieldEffect(invocation, "status", "agentToolInvocation"),
      toolId: yield* readStringFieldEffect(invocation, "toolId", "agentToolInvocation"),
    }
  })
}

function parseAgentArtifactEffect(
  value: unknown
): Effect.Effect<AgentArtifactJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const artifact = yield* decodeRecordEffect(value, "recordAgentArtifact response")

    return {
      agentRunId: yield* readStringFieldEffect(artifact, "agentRunId", "agentArtifact"),
      artifactType: yield* readStringFieldEffect(artifact, "artifactType", "agentArtifact"),
      id: yield* readStringFieldEffect(artifact, "id", "agentArtifact"),
      resourceId: yield* readStringFieldEffect(artifact, "resourceId", "agentArtifact"),
      resourceType: yield* readStringFieldEffect(artifact, "resourceType", "agentArtifact"),
      storageObjectId: yield* readNullableStringFieldEffect(
        artifact,
        "storageObjectId",
        "agentArtifact"
      ),
    }
  })
}

function parseApprovalResponseEffect(
  value: unknown,
  responseLabel: string
): Effect.Effect<AgentApprovalJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const approval = yield* decodeRecordEffect(value, responseLabel)

    return {
      agentRunId: yield* readStringFieldEffect(approval, "agentRunId", "agentApproval"),
      id: yield* readStringFieldEffect(approval, "id", "agentApproval"),
      status: yield* readStringFieldEffect(approval, "status", "agentApproval"),
    }
  })
}

function decodeAgentRunRecordEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<AgentRunJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      allowedToolIds: yield* readStringArrayFieldEffect(record, "allowedToolIdsJson", label),
      chatId: yield* readNullableStringFieldEffect(record, "chatId", label),
      id: yield* readStringFieldEffect(record, "id", label),
      organizationId: yield* readStringFieldEffect(record, "organizationId", label),
      status: yield* readStringFieldEffect(record, "status", label),
      triggerMessageId: yield* readNullableStringFieldEffect(record, "triggerMessageId", label),
      workspaceId: yield* readNullableStringFieldEffect(record, "workspaceId", label),
    }
  })
}
