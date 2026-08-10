import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { buildToolExecutionContext } from "./factories/index.js"
import { createHarnessDevToolsService } from "./harness.js"

describe("harness dev tools", () => {
  it.effect("provides the harness echo smoke-test tool", () =>
    Effect.gen(function* () {
      const service = createHarnessDevToolsService()
      const health = yield* service.checkHealthEffect()
      const tools = yield* service.listToolsEffect()
      const result = yield* service.executeToolEffect({
        context: buildToolExecutionContext(),
        input: {
          message: "hello",
        },
        toolId: "harness.echo",
      })

      assert.deepStrictEqual(health, {
        ok: true,
        packageName: "@repo/tools/testing",
        toolCount: 1,
      })
      assert.deepStrictEqual(tools, [
        {
          description: "A non-mutating harness smoke-test tool for agent lifecycle journeys.",
          id: "harness.echo",
          needsApproval: false,
          requiredActionIds: [],
          requiredPermissions: [
            {
              permissions: ["write"],
              resource: "harness",
            },
          ],
          strict: true,
          toolName: "harness_echo",
        },
      ])
      assert.deepStrictEqual(result, {
        ok: true,
      })
    })
  )
})
