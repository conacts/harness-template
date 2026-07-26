import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { z } from "zod/v4"

import { createAiSdkToolApproval, toAiSdkTool, toAiSdkTools } from "./ai-sdk.js"
import { ToolDefinitionError, ToolExecutionError, ToolInputValidationError } from "./errors.js"
import { defineTool } from "./tool.js"
import { buildToolExecutionContext } from "./testing/index.js"

class TestToolDomainError extends Schema.TaggedErrorClass<TestToolDomainError>()(
  "TestToolDomainError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({ message: "The test tool failed." })
  }
}

const toolExecutionOptions = {
  context: buildToolExecutionContext(),
  messages: [],
  toolCallId: "tool_call_123",
}

describe("AI SDK tool adapter", () => {
  it.effect("adapts an Effect-backed tool to an AI SDK tool", () =>
    Effect.gen(function* () {
      const definition = defineTool({
        id: "documents.parse",
        description: "Parse a document.",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ organizationId: z.string(), value: z.string() }),
        needsApproval: true,
        strict: true,
        executeEffect: ({ context, input }) =>
          Effect.succeed({
            organizationId: context.organizationId,
            value: input.value.toUpperCase(),
          }),
      })
      const aiTool = toAiSdkTool(definition, {
        getExecutionContext: () => buildToolExecutionContext(),
      })
      const execute = aiTool.execute

      assert.ok(execute)
      assert.strictEqual(aiTool.description, "Parse a document.")
      assert.ok(!("needsApproval" in aiTool))
      assert.strictEqual(aiTool.strict, true)
      assert.deepStrictEqual(aiTool.metadata, {
        package: "@repo/tools",
        requiredPermissions: [],
        toolId: "documents.parse",
      })

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(
            {
              value: "policy",
            },
            toolExecutionOptions
          )
        )
      )

      assert.deepStrictEqual(output, {
        organizationId: "org_123",
        value: "POLICY",
      })
    })
  )

  it.effect("keeps dynamic approval functions compatible with AI SDK tools", () =>
    Effect.gen(function* () {
      let approvalOrganizationId: string | null = null
      const definition = defineTool({
        id: "payments.refund",
        inputSchema: z.object({ amount: z.number() }),
        outputSchema: z.object({ approved: z.boolean() }),
        needsApproval: ({ amount }, { context }) => {
          approvalOrganizationId = context.organizationId

          return amount > 100
        },
        executeEffect: () => Effect.succeed({ approved: true }),
      })
      const approval = createAiSdkToolApproval(definition, {
        getExecutionContext: () =>
          buildToolExecutionContext({
            organizationId: "org_from_context_provider",
          }),
      })
      const approvalStatus = yield* Effect.promise(() =>
        Promise.resolve(
          approval(
            { amount: 101 },
            {
              messages: [],
              runtimeContext: undefined,
              toolCallId: "tool_call_123",
              toolContext: toolExecutionOptions.context,
            }
          )
        )
      )

      assert.strictEqual(approvalStatus, "user-approval")
      assert.strictEqual(approvalOrganizationId, "org_from_context_provider")
    })
  )

  it.effect("wraps Effect domain failures for AI SDK execution", () =>
    Effect.gen(function* () {
      const definition = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: () => Effect.fail(new TestToolDomainError()),
      })
      const aiTool = toAiSdkTool(definition, {
        getExecutionContext: () => buildToolExecutionContext(),
      })
      const execute = aiTool.execute

      assert.ok(execute)

      const error = yield* Effect.flip(
        Effect.tryPromise({
          try: () =>
            Promise.resolve(
              execute(
                {
                  value: "policy",
                },
                toolExecutionOptions
              )
            ),
          catch: (cause) => cause,
        })
      )

      assert.instanceOf(error, ToolExecutionError)
      assert.strictEqual(error.toolId, "documents.parse")
      assert.instanceOf(error.cause, TestToolDomainError)
    })
  )

  it.effect("preserves primitive validation failures for AI SDK execution", () =>
    Effect.gen(function* () {
      const definition = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })
      const aiTool = toAiSdkTool(definition, {
        getExecutionContext: () => buildToolExecutionContext(),
      })
      const execute = aiTool.execute

      assert.ok(execute)

      const invalidToolInput = yield* Effect.sync(() => JSON.parse('{"value":123}'))
      const error = yield* Effect.flip(
        Effect.tryPromise({
          try: () => Promise.resolve(execute(invalidToolInput, toolExecutionOptions)),
          catch: (cause) => cause,
        })
      )

      assert.instanceOf(error, ToolInputValidationError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("creates AI SDK tool sets keyed by toolName", () =>
    Effect.sync(() => {
      const definition = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })
      const tools = toAiSdkTools([definition], {
        getExecutionContext: () => buildToolExecutionContext(),
      })

      assert.deepStrictEqual(Object.keys(tools), ["documents_parse"])
    })
  )

  it.effect("rejects duplicate AI SDK tool names", () =>
    Effect.sync(() => {
      const firstDefinition = defineTool({
        id: "documents.parse-file",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })
      const secondDefinition = defineTool({
        id: "documents.parse_file",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })

      assert.throws(
        () =>
          toAiSdkTools([firstDefinition, secondDefinition], {
            getExecutionContext: () => buildToolExecutionContext(),
          }),
        ToolDefinitionError
      )
    })
  )
})
