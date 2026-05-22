import { Effect } from "effect"

import type { JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  completeAgentRunStep,
  createAgentProfileStep,
  listAgentRunsStep,
  recordAgentStepStep,
  recordAgentToolInvocationStep,
  requestAgentApprovalStep,
  resolveAgentApprovalStep,
  startAgentRunStep,
  type AgentApprovalJourneyStep,
  type AgentProfileJourneyStep,
  type AgentRunJourneyStep,
  type AgentRunListJourneyStep,
  type AgentRunStepJourneyStep,
  type AgentToolInvocationJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateAgentLifecycleFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateAgentLifecycleFlowResult = {
  readonly approval: AgentApprovalJourneyStep
  readonly completedRun: AgentRunJourneyStep
  readonly completedTool: AgentToolInvocationJourneyStep
  readonly listedRuns: AgentRunListJourneyStep
  readonly modelStep: AgentRunStepJourneyStep
  readonly pendingTool: AgentToolInvocationJourneyStep
  readonly profile: AgentProfileJourneyStep
  readonly resolvedApproval: AgentApprovalJourneyStep
  readonly startedRun: AgentRunJourneyStep
}

export type CreateAgentLifecycleFlow = (
  input: CreateAgentLifecycleFlowInput
) => Effect.Effect<CreateAgentLifecycleFlowResult, JourneyError>

export const createAgentLifecycleFlow: CreateAgentLifecycleFlow = Effect.fn(
  "journeys.flows.createAgentLifecycle"
)(function* (input: CreateAgentLifecycleFlowInput) {
  const { scenario } = input
  const profile = yield* runJourneyStepEffect("create agent profile", () =>
    createAgentProfileStep(scenario.api, {
      defaultModelProfile: "fast",
      description: "Exercises the e2e journey ledger.",
      name: "Journey Agent",
      slug: `journey-agent-${scenario.organizationId.slice(-8)}`,
    })
  )
  const startedRun = yield* runJourneyStepEffect("start agent run", () =>
    startAgentRunStep(scenario.api, {
      agentProfileId: profile.id,
      allowedToolIds: ["harness.echo"],
      objective: "Complete a fake journey tool lifecycle.",
      origin: "api",
      permissions: ["harness:write"],
      workspaceId: scenario.workspaceId,
    })
  )
  const modelStep = yield* runJourneyStepEffect("record agent model step", () =>
    recordAgentStepStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        kind: "model_call",
        sequence: 0,
        status: "completed",
        title: "Plan fake tool work",
      },
    })
  )
  const pendingTool = yield* runJourneyStepEffect("record pending agent tool invocation", () =>
    recordAgentToolInvocationStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        input: {
          message: "hello",
        },
        redactedInputJson: {
          message: "hello",
        },
        status: "pending",
        toolCallId: "journey_fake_tool_1",
        toolId: "harness.echo",
        toolName: "harness_echo",
      },
    })
  )
  const approval = yield* runJourneyStepEffect("request agent approval", () =>
    requestAgentApprovalStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        reason: "The journey requires an explicit approval checkpoint.",
        toolInvocationId: pendingTool.id,
      },
    })
  )
  const resolvedApproval = yield* runJourneyStepEffect("resolve agent approval", () =>
    resolveAgentApprovalStep(scenario.api, {
      approvalRequestId: approval.id,
      values: {
        resolvedByUserId: scenario.userId,
        status: "approved",
      },
    })
  )
  const completedTool = yield* runJourneyStepEffect("record completed agent tool invocation", () =>
    recordAgentToolInvocationStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        output: {
          ok: true,
        },
        redactedOutputJson: {
          ok: true,
        },
        status: "completed",
        toolCallId: "journey_fake_tool_1",
        toolId: "harness.echo",
        toolName: "harness_echo",
      },
    })
  )
  const completedRun = yield* runJourneyStepEffect("complete agent run", () =>
    completeAgentRunStep(scenario.api, {
      agentRunId: startedRun.id,
    })
  )
  const listedRuns = yield* runJourneyStepEffect("list completed agent runs", () =>
    listAgentRunsStep(scenario.api, {
      limit: 10,
      status: "completed",
    })
  )

  return {
    approval,
    completedRun,
    completedTool,
    listedRuns,
    modelStep,
    pendingTool,
    profile,
    resolvedApproval,
    startedRun,
  }
})
