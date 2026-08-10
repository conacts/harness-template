import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod/v4"

import { createRegisteredTool, defineTool } from "./tool.js"
import { createToolsService } from "./service.js"
import { buildToolExecutionContext } from "./testing/index.js"

describe("createToolsService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createToolsService({
        tools: [
          createRegisteredTool(
            defineTool({
              id: "documents.parse",
              inputSchema: z.object({ value: z.string() }),
              outputSchema: z.object({ value: z.string() }),
              executeEffect: ({ input }) => Effect.succeed(input),
            })
          ),
        ],
      })
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        toolCount: 1,
        ok: true,
        packageName: "@repo/tools",
      })
    })
  )

  it.effect("lists, fetches, and executes registered tools", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          id: "documents.parse",
          description: "Parse a document.",
          inputSchema: z.object({ value: z.string() }),
          needsApproval: true,
          outputSchema: z.object({ organizationId: z.string(), value: z.string() }),
          requiredPermissions: [{ resource: "documents", permissions: ["parse"] }],
          strict: true,
          executeEffect: ({ context, input }) =>
            Effect.succeed({
              organizationId: context.organizationId,
              value: input.value.toUpperCase(),
            }),
        })
      )
      const service = createToolsService({ tools: [tool] })
      const tools = yield* service.listToolsEffect()
      const foundTool = yield* service.getToolEffect("documents.parse")
      const result = yield* service.executeToolEffect({
        toolId: "documents.parse",
        context: buildToolExecutionContext(),
        input: {
          value: "policy",
        },
      })

      assert.deepStrictEqual(tools, [tool.descriptor])
      assert.deepStrictEqual(tools[0], {
        description: "Parse a document.",
        id: "documents.parse",
        needsApproval: true,
        requiredActionIds: [],
        requiredPermissions: [{ resource: "documents", permissions: ["parse"] }],
        strict: true,
        toolName: "documents_parse",
      })
      assert.deepStrictEqual(foundTool.descriptor, tool.descriptor)
      assert.deepStrictEqual(result, {
        organizationId: "org_123",
        value: "POLICY",
      })
    })
  )
})
