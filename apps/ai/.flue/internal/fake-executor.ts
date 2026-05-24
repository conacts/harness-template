import {
  type AgentOrganizationContext,
  type AgentRunRecord,
  type AgentsService,
} from "@repo/agents"
import { Effect } from "effect"

export type ExecuteAgentRunRequest = {
  readonly agentRunId: string
  readonly correlationId?: string | null
  readonly organizationId: string
  readonly requestId?: string | null
  readonly workspaceId?: string | null
}

type ExecuteAgentRunResult = {
  readonly agentRunId: string
  readonly status: AgentRunRecord["status"]
}

export const executeFakeAgentRunEffect = Effect.fn("ai.fakeExecutor.execute")(function* (
  agents: AgentsService,
  input: ExecuteAgentRunRequest
) {
  const context = createExecutionContext(input)
  const run = yield* agents.getAgentRunEffect(context, {
    agentRunId: input.agentRunId,
  })

  yield* recordCompletedSystemStepEffect(agents, context, {
    agentRunId: run.id,
    summary: "The AI runtime accepted the durable agent run.",
    title: "runtime accepted",
  })
  yield* recordCompletedSystemStepEffect(agents, context, {
    agentRunId: run.id,
    summary: "The fake executor completed without model or tool work.",
    title: "fake execution completed",
  })

  const completedRun = yield* agents.completeAgentRunEffect(context, {
    agentRunId: run.id,
  })

  return {
    agentRunId: completedRun.id,
    status: completedRun.status,
  } satisfies ExecuteAgentRunResult
})

function createExecutionContext(input: ExecuteAgentRunRequest): AgentOrganizationContext {
  return {
    actor: {
      id: "apps/ai",
      type: "system",
    },
    correlationId: input.correlationId ?? null,
    organizationId: input.organizationId,
    requestId: input.requestId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function recordCompletedSystemStepEffect(
  agents: AgentsService,
  context: AgentOrganizationContext,
  input: {
    readonly agentRunId: string
    readonly summary: string
    readonly title: string
  }
) {
  return Effect.gen(function* () {
    const sequence = yield* agents.getNextAgentRunStepSequenceEffect(context, {
      agentRunId: input.agentRunId,
    })

    return yield* agents.recordAgentStepEffect(context, {
      agentRunId: input.agentRunId,
      kind: "system",
      metadataJson: {
        executor: "fake",
        runtime: "apps/ai",
      },
      sequence,
      status: "completed",
      summary: input.summary,
      title: input.title,
    })
  })
}
