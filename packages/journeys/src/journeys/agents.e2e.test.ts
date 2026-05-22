import { describe, expect, test } from "../test.js"
import {
  completeAgentRunStep,
  createAgentProfileStep,
  listAgentRunsStep,
  listAuditActionsForOrganizationStep,
  recordAgentStepStep,
  recordAgentToolInvocationStep,
  requestAgentApprovalStep,
  resolveAgentApprovalStep,
  startAgentRunStep,
} from "../steps/index.js"

describe("agents API journey", () => {
  test("records a full agent lifecycle through API-visible steps", async ({ scenario }) => {
    const profile = await createAgentProfileStep(scenario.api, {
      defaultModelProfile: "fast",
      description: "Exercises the e2e journey ledger.",
      name: "Journey Agent",
      slug: `journey-agent-${scenario.organizationId.slice(-8)}`,
    })
    const startedRun = await startAgentRunStep(scenario.api, {
      agentProfileId: profile.id,
      allowedToolIds: ["harness.echo"],
      objective: "Complete a fake journey tool lifecycle.",
      origin: "api",
      permissions: ["harness:write"],
      workspaceId: scenario.workspaceId,
    })
    const modelStep = await recordAgentStepStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        kind: "model_call",
        sequence: 0,
        status: "completed",
        title: "Plan fake tool work",
      },
    })
    const pendingTool = await recordAgentToolInvocationStep(scenario.api, {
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
    const approval = await requestAgentApprovalStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        reason: "The journey requires an explicit approval checkpoint.",
        toolInvocationId: pendingTool.id,
      },
    })
    const resolvedApproval = await resolveAgentApprovalStep(scenario.api, {
      approvalRequestId: approval.id,
      values: {
        resolvedByUserId: scenario.userId,
        status: "approved",
      },
    })
    const completedTool = await recordAgentToolInvocationStep(scenario.api, {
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
    const completedRun = await completeAgentRunStep(scenario.api, {
      agentRunId: startedRun.id,
    })
    const listedRuns = await listAgentRunsStep(scenario.api, {
      limit: 10,
      status: "completed",
    })
    const auditActions = await listAuditActionsForOrganizationStep(scenario.organizationId)

    expect(profile.organizationId).toBe(scenario.organizationId)
    expect(startedRun.allowedToolIds).toEqual(["harness.echo"])
    expect(modelStep.status).toBe("completed")
    expect(pendingTool.status).toBe("pending")
    expect(approval.status).toBe("pending")
    expect(resolvedApproval.status).toBe("approved")
    expect(completedTool.id).toBe(pendingTool.id)
    expect(completedTool.status).toBe("completed")
    expect(completedRun.status).toBe("completed")
    expect(listedRuns.total).toBe(1)
    expect(listedRuns.runs.map((run) => run.id)).toContain(completedRun.id)
    expect(auditActions).toEqual(
      expect.arrayContaining([
        "agent.profile.created",
        "agent.run.started",
        "agent.run.step.recorded",
        "agent.tool.invoked",
        "agent.approval.requested",
        "agent.approval.resolved",
        "agent.run.completed",
        "workspace.created",
      ])
    )
  })
})
