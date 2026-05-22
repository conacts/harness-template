import type {
  CreateAgentProfileRequest,
  CancelAgentRunRequest,
  FailAgentRunRequest,
  JourneyApiClient,
  ListAgentRunsQuery,
  RecordAgentStepRequest,
  RecordAgentToolInvocationRequest,
  RequestAgentApprovalRequest,
  ResolveAgentApprovalRequest,
  StartAgentRunRequest,
} from "../api-client.js"
import {
  assertRecord,
  readNumberField,
  readRecordArrayField,
  readRecordField,
  readStringArrayField,
  readStringField,
} from "../assertions.js"

export type AgentProfileJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly slug: string
}

export type AgentRunJourneyStep = {
  readonly allowedToolIds: string[]
  readonly id: string
  readonly organizationId: string
  readonly status: string
}

export type AgentRunListJourneyStep = {
  readonly runs: AgentRunJourneyStep[]
  readonly total: number
}

export type AgentRunStepJourneyStep = {
  readonly agentRunId: string
  readonly id: string
  readonly kind: string
  readonly status: string
}

export type AgentToolInvocationJourneyStep = {
  readonly agentRunId: string
  readonly id: string
  readonly status: string
  readonly toolId: string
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
  const profile = assertRecord(await api.createAgentProfile(input), "createAgentProfile response")

  return {
    id: readStringField(profile, "id", "agentProfile"),
    organizationId: readStringField(profile, "organizationId", "agentProfile"),
    slug: readStringField(profile, "slug", "agentProfile"),
  }
}

export async function startAgentRunStep(
  api: JourneyApiClient,
  input: StartAgentRunRequest
): Promise<AgentRunJourneyStep> {
  const response = assertRecord(await api.startAgentRun(input), "startAgentRun response")
  const run = readRecordField(response, "run", "startAgentRun")

  return parseAgentRun(run, "agentRun")
}

export async function getAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string }
): Promise<AgentRunJourneyStep> {
  const run = assertRecord(await api.getAgentRun(input), "getAgentRun response")

  return parseAgentRun(run, "agentRun")
}

export async function listAgentRunsStep(
  api: JourneyApiClient,
  query: ListAgentRunsQuery = {}
): Promise<AgentRunListJourneyStep> {
  const response = assertRecord(await api.listAgentRuns(query), "listAgentRuns response")
  const runRecords = readRecordArrayField(response, "runs", "agentRunList")

  return {
    runs: runRecords.map((run) => parseAgentRun(run, "agentRunList.run")),
    total: readNumberField(response, "total", "agentRunList"),
  }
}

export async function recordAgentStepStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RecordAgentStepRequest }
): Promise<AgentRunStepJourneyStep> {
  const step = assertRecord(
    await api.recordAgentStep({ agentRunId: input.agentRunId }, input.values),
    "recordAgentStep response"
  )

  return {
    agentRunId: readStringField(step, "agentRunId", "agentRunStep"),
    id: readStringField(step, "id", "agentRunStep"),
    kind: readStringField(step, "kind", "agentRunStep"),
    status: readStringField(step, "status", "agentRunStep"),
  }
}

export async function recordAgentToolInvocationStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RecordAgentToolInvocationRequest }
): Promise<AgentToolInvocationJourneyStep> {
  const invocation = assertRecord(
    await api.recordAgentToolInvocation({ agentRunId: input.agentRunId }, input.values),
    "recordAgentToolInvocation response"
  )

  return {
    agentRunId: readStringField(invocation, "agentRunId", "agentToolInvocation"),
    id: readStringField(invocation, "id", "agentToolInvocation"),
    status: readStringField(invocation, "status", "agentToolInvocation"),
    toolId: readStringField(invocation, "toolId", "agentToolInvocation"),
  }
}

export async function requestAgentApprovalStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: RequestAgentApprovalRequest }
): Promise<AgentApprovalJourneyStep> {
  const approval = assertRecord(
    await api.requestAgentApproval({ agentRunId: input.agentRunId }, input.values),
    "requestAgentApproval response"
  )

  return parseApproval(approval)
}

export async function resolveAgentApprovalStep(
  api: JourneyApiClient,
  input: { readonly approvalRequestId: string; readonly values: ResolveAgentApprovalRequest }
): Promise<AgentApprovalJourneyStep> {
  const approval = assertRecord(
    await api.resolveAgentApproval({ approvalRequestId: input.approvalRequestId }, input.values),
    "resolveAgentApproval response"
  )

  return parseApproval(approval)
}

export async function completeAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string }
): Promise<AgentRunJourneyStep> {
  const run = assertRecord(await api.completeAgentRun(input), "completeAgentRun response")

  return parseAgentRun(run, "agentRun")
}

export async function failAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: FailAgentRunRequest }
): Promise<AgentRunJourneyStep> {
  const run = assertRecord(
    await api.failAgentRun({ agentRunId: input.agentRunId }, input.values),
    "failAgentRun response"
  )

  return parseAgentRun(run, "agentRun")
}

export async function cancelAgentRunStep(
  api: JourneyApiClient,
  input: { readonly agentRunId: string; readonly values: CancelAgentRunRequest }
): Promise<AgentRunJourneyStep> {
  const run = assertRecord(
    await api.cancelAgentRun({ agentRunId: input.agentRunId }, input.values),
    "cancelAgentRun response"
  )

  return parseAgentRun(run, "agentRun")
}

function parseAgentRun(
  record: Readonly<Record<string, unknown>>,
  label: string
): AgentRunJourneyStep {
  return {
    allowedToolIds: readStringArrayField(record, "allowedToolIdsJson", label),
    id: readStringField(record, "id", label),
    organizationId: readStringField(record, "organizationId", label),
    status: readStringField(record, "status", label),
  }
}

function parseApproval(record: Readonly<Record<string, unknown>>): AgentApprovalJourneyStep {
  return {
    agentRunId: readStringField(record, "agentRunId", "agentApproval"),
    id: readStringField(record, "id", "agentApproval"),
    status: readStringField(record, "status", "agentApproval"),
  }
}
