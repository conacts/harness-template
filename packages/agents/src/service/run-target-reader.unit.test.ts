import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAgentRunTargetReader } from "./run-target-reader.js"

describe("createAgentRunTargetReader", () => {
  it.effect("translates the narrow run target input to the Agents resource-link port", () =>
    Effect.gen(function* () {
      const calls: unknown[] = []
      const reader = createAgentRunTargetReader({
        getAgentResourceLinkTargetEffect: (input) =>
          Effect.sync(() => {
            calls.push(input)

            return {
              id: input.resourceId,
              organizationId: input.organizationId,
              workspaceId: "workspace_1",
            }
          }),
      })

      const target = yield* reader.getAgentRunTargetEffect({
        agentRunId: "agrun_1",
        organizationId: "org_1",
      })

      assert.deepStrictEqual(calls, [
        {
          organizationId: "org_1",
          resourceId: "agrun_1",
          resourceType: "agent_run",
        },
      ])
      assert.deepStrictEqual(target, {
        id: "agrun_1",
        organizationId: "org_1",
        workspaceId: "workspace_1",
      })
    })
  )
})
