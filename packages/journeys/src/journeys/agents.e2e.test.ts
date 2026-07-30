import { Effect } from "effect"

import { createAgentLifecycleFlow, expectAuditActionsFlow } from "../flows/index.js"
import { listAgentRunsStep, startAgentRunStep } from "../steps/index.js"
import { describe, expect, test } from "../test.js"

describe("agents API journey", () => {
  test("records a full agent lifecycle through API-visible steps", async ({ scenario }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const lifecycle = yield* createAgentLifecycleFlow({ scenario })
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "agent.profile.created",
            "agent.run.started",
            "agent.run.step.recorded",
            "agent.tool.invoked",
            "agent.approval.requested",
            "agent.approval.resolved",
            "agent.run.completed",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...lifecycle,
          auditActions: audit.actions,
        }
      })
    )

    expect(result.profile.organizationId).toBe(scenario.organizationId)
    expect(result.startedRun.allowedToolIds).toEqual(["harness.echo"])
    expect(result.modelStep.status).toBe("completed")
    expect(result.pendingTool.status).toBe("pending")
    expect(result.approval.status).toBe("pending")
    expect(result.resolvedApproval.status).toBe("approved")
    expect(result.completedTool.id).toBe(result.pendingTool.id)
    expect(result.completedTool.status).toBe("completed")
    expect(result.completedRun.status).toBe("completed")
    expect(result.listedRuns.total).toBe(1)
    expect(result.listedRuns.runs.map((run) => run.id)).toContain(result.completedRun.id)
    expect(result.auditActions).toEqual(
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

  test("continues through bounded run pages without duplicate cursor tokens", async ({
    scenario,
  }) => {
    const profileId = (await Effect.runPromise(createAgentLifecycleFlow({ scenario }))).profile.id

    await startAgentRunStep(scenario.api, {
      agentProfileId: profileId,
      allowedToolIds: ["harness.echo"],
      objective: "Create a second paginated run.",
      origin: "api",
      permissions: ["harness:write"],
      workspaceId: scenario.workspaceId,
    })
    await startAgentRunStep(scenario.api, {
      agentProfileId: profileId,
      allowedToolIds: ["harness.echo"],
      objective: "Create a third paginated run.",
      origin: "api",
      permissions: ["harness:write"],
      workspaceId: scenario.workspaceId,
    })

    const seenCursors = new Set<string>()
    const runIds: string[] = []
    let cursor: string | undefined
    let total: number | undefined

    for (let pageNumber = 0; pageNumber < 4; pageNumber += 1) {
      const page = await listAgentRunsStep(scenario.api, {
        cursor,
        limit: 1,
        workspaceId: scenario.workspaceId,
      })

      total = page.total
      runIds.push(...page.runs.map(({ id }) => id))

      if (page.nextCursor === null) {
        cursor = undefined
        break
      }

      expect(seenCursors.has(page.nextCursor)).toBe(false)
      seenCursors.add(page.nextCursor)
      cursor = page.nextCursor
    }

    expect(cursor).toBeUndefined()
    expect(total).toBe(3)
    expect(runIds).toHaveLength(3)
    expect(new Set(runIds).size).toBe(3)
  })
})
