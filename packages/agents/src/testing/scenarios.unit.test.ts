import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createCompletedAgentRunScenarioEffect } from "./scenarios/index.js"

describe("agents testing scenarios", () => {
  it.effect("creates a completed agent run with tool, approval, step, and artifact records", () =>
    Effect.gen(function* () {
      const scenario = yield* createCompletedAgentRunScenarioEffect()

      assert.strictEqual(scenario.profile.status, "active")
      assert.strictEqual(scenario.run.status, "running")
      assert.strictEqual(scenario.completedRun.status, "completed")
      assert.strictEqual(scenario.permissionSnapshot.agentRunId, scenario.run.id)
      assert.strictEqual(scenario.approval.status, "approved")
      assert.strictEqual(scenario.toolInvocation.status, "completed")
      assert.strictEqual(scenario.step.toolInvocationId, scenario.toolInvocation.id)
      assert.strictEqual(scenario.artifact.agentRunId, scenario.run.id)
      assert.deepStrictEqual(
        scenario.repository.listArtifacts().map((artifact) => artifact.id),
        [scenario.artifact.id]
      )
      assert.ok(
        scenario.auditEvents.some((event) => event.action === "agent.run.completed"),
        "expected completed-run audit event"
      )
    })
  )
})
