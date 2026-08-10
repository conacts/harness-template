import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod/v4"

import { createRegisteredTool, defineTool } from "./tool.js"
import { ToolDefinitionError, ToolNotFoundError } from "./errors.js"
import { createToolRegistryEffect } from "./registry.js"
import { buildToolExecutionContext } from "./testing/index.js"

describe("tool registry", () => {
  it.effect("rejects invalid tool ids", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          id: "Documents.Parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          executeEffect: ({ input }) => Effect.succeed(input),
        })
      )
      const error = yield* Effect.flip(createToolRegistryEffect({ tools: [tool] }))

      assert.instanceOf(error, ToolDefinitionError)
      assert.strictEqual(error.toolId, "Documents.Parse")
    })
  )

  it.effect("rejects duplicate tool ids", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          id: "documents.parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          executeEffect: ({ input }) => Effect.succeed(input),
        })
      )
      const error = yield* Effect.flip(createToolRegistryEffect({ tools: [tool, tool] }))

      assert.instanceOf(error, ToolDefinitionError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("rejects duplicate AI SDK tool names", () =>
    Effect.gen(function* () {
      const firstTool = createRegisteredTool(
        defineTool({
          id: "documents.parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          toolName: "documentTool",
          executeEffect: ({ input }) => Effect.succeed(input),
        })
      )
      const secondTool = createRegisteredTool(
        defineTool({
          id: "documents.extract",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          toolName: "documentTool",
          executeEffect: ({ input }) => Effect.succeed(input),
        })
      )
      const error = yield* Effect.flip(createToolRegistryEffect({ tools: [firstTool, secondTool] }))

      assert.instanceOf(error, ToolDefinitionError)
      assert.strictEqual(error.toolId, "documents.extract")
    })
  )

  it.effect("rejects invalid AI SDK tool names", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          id: "documents.parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          toolName: "Documents.Parse",
          executeEffect: ({ input }) => Effect.succeed(input),
        })
      )
      const error = yield* Effect.flip(createToolRegistryEffect({ tools: [tool] }))

      assert.instanceOf(error, ToolDefinitionError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("rejects invalid permission metadata", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          id: "documents.parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          requiredPermissions: [{ resource: "Documents", permissions: ["parse"] }],
          executeEffect: ({ input }) => Effect.succeed(input),
        })
      )
      const error = yield* Effect.flip(createToolRegistryEffect({ tools: [tool] }))

      assert.instanceOf(error, ToolDefinitionError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("rejects invalid required action ids", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          executeEffect: ({ input }) => Effect.succeed(input),
          id: "documents.parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          requiredActionIds: ["Documents.Parse"],
        })
      )
      const error = yield* Effect.flip(createToolRegistryEffect({ tools: [tool] }))

      assert.instanceOf(error, ToolDefinitionError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("returns typed not found errors", () =>
    Effect.gen(function* () {
      const registry = yield* createToolRegistryEffect({ tools: [] })
      const error = yield* Effect.flip(
        registry.executeToolEffect({
          toolId: "documents.parse",
          context: buildToolExecutionContext(),
          input: {
            value: "policy",
          },
        })
      )

      assert.instanceOf(error, ToolNotFoundError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )
})
