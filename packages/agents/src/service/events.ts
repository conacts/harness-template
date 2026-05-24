import { Effect } from "effect"

import {
  agentArtifactResourceType,
  agentRunResourceType,
  agentRunStepResourceType,
  agentToolInvocationResourceType,
  type AgentJsonObject,
  type AgentJsonValue,
  type AgentOrganizationContext,
  type AgentRunEventKind,
} from "../agents.js"
import type {
  AgentArtifactRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentToolInvocationRecord,
} from "../repository/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { getRunRecordEffect } from "./records.js"
import { assertContextEffect } from "./scope.js"
import type { AgentRunEventRecord, AgentsService } from "./types.js"

type EventDraft = Omit<AgentRunEventRecord, "sequence">

export function createAgentRunEventOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "listAgentRunEventsEffect"> {
  const listAgentRunEventsEffect = Effect.fn("agents.service.listRunEvents")(function* (
    context: AgentOrganizationContext,
    input: { readonly agentRunId: string }
  ) {
    yield* assertContextEffect(context)

    const repository = yield* dependencies.resolveRepositoryEffect()
    const run = yield* getRunRecordEffect(repository, context, input.agentRunId)
    const steps = yield* repository.listAgentRunStepsEffect({
      agentRunId: run.id,
      organizationId: run.organizationId,
    })
    const toolInvocations = yield* repository.listAgentRunToolInvocationsEffect({
      agentRunId: run.id,
      organizationId: run.organizationId,
    })
    const artifacts = yield* repository.listAgentRunArtifactsEffect({
      agentRunId: run.id,
      organizationId: run.organizationId,
    })

    return assignEventSequences([
      createRunStartedEvent(run),
      ...steps.map(createStepRecordedEvent),
      ...toolInvocations.map(createToolInvocationRecordedEvent),
      ...artifacts.map(createArtifactRecordedEvent),
      ...createTerminalRunEvents(run),
    ])
  })

  return {
    listAgentRunEventsEffect,
  }
}

function createRunStartedEvent(run: AgentRunRecord): EventDraft {
  return createEvent({
    agentRunId: run.id,
    id: `${run.id}:started`,
    kind: "run.started",
    metadataJson: {
      origin: run.origin,
    },
    occurredAt: run.startedAt ?? run.createdAt,
    organizationId: run.organizationId,
    resourceId: run.id,
    resourceType: agentRunResourceType,
    status: "running",
    title: "Run started",
    workspaceId: run.workspaceId,
  })
}

function createTerminalRunEvents(run: AgentRunRecord): readonly EventDraft[] {
  if (run.completedAt) {
    return [
      createRunTerminalEvent(run, {
        kind: "run.completed",
        occurredAt: run.completedAt,
        status: "completed",
        title: "Run completed",
      }),
    ]
  }

  if (run.failedAt) {
    return [
      createRunTerminalEvent(run, {
        kind: "run.failed",
        metadataJson: {
          errorCode: run.errorCode,
        },
        occurredAt: run.failedAt,
        status: "failed",
        summary: run.errorMessage,
        title: "Run failed",
      }),
    ]
  }

  if (run.canceledAt) {
    return [
      createRunTerminalEvent(run, {
        kind: "run.canceled",
        metadataJson: {
          errorCode: run.errorCode,
        },
        occurredAt: run.canceledAt,
        status: "canceled",
        summary: run.errorMessage,
        title: "Run canceled",
      }),
    ]
  }

  return []
}

function createRunTerminalEvent(
  run: AgentRunRecord,
  input: {
    readonly kind: Extract<AgentRunEventKind, "run.canceled" | "run.completed" | "run.failed">
    readonly metadataJson?: AgentJsonObject
    readonly occurredAt: Date
    readonly status: string
    readonly summary?: string | null
    readonly title: string
  }
): EventDraft {
  return createEvent({
    agentRunId: run.id,
    id: `${run.id}:${input.status}`,
    kind: input.kind,
    metadataJson: input.metadataJson ?? null,
    occurredAt: input.occurredAt,
    organizationId: run.organizationId,
    resourceId: run.id,
    resourceType: agentRunResourceType,
    status: input.status,
    summary: input.summary ?? null,
    title: input.title,
    workspaceId: run.workspaceId,
  })
}

function createStepRecordedEvent(step: AgentRunStepRecord): EventDraft {
  return createEvent({
    agentRunId: step.agentRunId,
    id: `${step.id}:recorded`,
    kind: "step.recorded",
    metadataJson: normalizeAgentJsonObject(step.metadataJson),
    occurredAt: step.completedAt ?? step.failedAt ?? step.startedAt ?? step.createdAt,
    organizationId: step.organizationId,
    resourceId: step.id,
    resourceType: agentRunStepResourceType,
    status: step.status,
    summary: step.summary,
    title: step.title,
    workspaceId: step.workspaceId,
  })
}

function createToolInvocationRecordedEvent(tool: AgentToolInvocationRecord): EventDraft {
  return createEvent({
    agentRunId: tool.agentRunId,
    id: `${tool.id}:recorded`,
    kind: "tool_invocation.recorded",
    metadataJson: {
      approvalRequired: tool.approvalRequired,
      toolCallId: tool.toolCallId,
      toolId: tool.toolId,
      toolName: tool.toolName,
    },
    occurredAt:
      tool.completedAt ??
      tool.failedAt ??
      tool.deniedAt ??
      tool.canceledAt ??
      tool.startedAt ??
      tool.createdAt,
    organizationId: tool.organizationId,
    resourceId: tool.id,
    resourceType: agentToolInvocationResourceType,
    status: tool.status,
    title: `Tool invocation: ${tool.toolId}`,
    workspaceId: tool.workspaceId,
  })
}

function createArtifactRecordedEvent(artifact: AgentArtifactRecord): EventDraft {
  return createEvent({
    agentRunId: artifact.agentRunId,
    id: `${artifact.id}:recorded`,
    kind: "artifact.recorded",
    metadataJson: normalizeAgentJsonObject(artifact.metadataJson),
    occurredAt: artifact.createdAt,
    organizationId: artifact.organizationId,
    resourceId: artifact.id,
    resourceType: agentArtifactResourceType,
    status: null,
    summary: artifact.label,
    title: `Artifact recorded: ${artifact.artifactType}`,
    workspaceId: artifact.workspaceId,
  })
}

function createEvent(input: EventDraft): EventDraft {
  return input
}

function assignEventSequences(events: readonly EventDraft[]): readonly AgentRunEventRecord[] {
  return [...events].sort(compareEvents).map((event, sequence) => ({
    ...event,
    sequence,
  }))
}

function compareEvents(left: EventDraft, right: EventDraft): number {
  const occurredAtDelta = left.occurredAt.getTime() - right.occurredAt.getTime()

  if (occurredAtDelta !== 0) {
    return occurredAtDelta
  }

  const priorityDelta = getEventPriority(left.kind) - getEventPriority(right.kind)

  if (priorityDelta !== 0) {
    return priorityDelta
  }

  return left.id.localeCompare(right.id)
}

function getEventPriority(kind: AgentRunEventKind): number {
  switch (kind) {
    case "run.started":
      return 0
    case "step.recorded":
      return 10
    case "tool_invocation.recorded":
      return 20
    case "artifact.recorded":
      return 30
    case "run.completed":
    case "run.failed":
    case "run.canceled":
      return 100
  }
}

function normalizeAgentJsonObject(
  value: Readonly<Record<string, unknown>> | null
): AgentJsonObject | null {
  if (!value) {
    return null
  }

  const normalized: Record<string, AgentJsonValue> = {}

  for (const [key, entry] of Object.entries(value)) {
    const jsonValue = normalizeAgentJsonValue(entry)

    if (jsonValue !== undefined) {
      normalized[key] = jsonValue
    }
  }

  return normalized
}

function normalizeAgentJsonValue(value: unknown): AgentJsonValue | undefined {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value
  }

  if (Array.isArray(value)) {
    const normalized = value
      .map((entry) => normalizeAgentJsonValue(entry))
      .filter((entry): entry is AgentJsonValue => entry !== undefined)

    return normalized
  }

  if (isReadonlyRecord(value)) {
    return normalizeAgentJsonObject(value)
  }

  return undefined
}

function isReadonlyRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
