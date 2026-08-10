import { assert, describe, it } from "@effect/vitest"
import { jsonSchema } from "ai"
import { Effect, Schema } from "effect"
import { z } from "zod/v4"

import {
  createRegisteredTool,
  createToolName,
  defineTool,
  describeTool,
  executeToolEffect,
  type ToolSchema,
} from "./tool.js"
import {
  ToolExecutionError,
  ToolInputValidationError,
  ToolOutputValidationError,
} from "./errors.js"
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

type TextValueValidationResult =
  | {
      readonly success: true
      readonly value: {
        readonly value: string
      }
    }
  | {
      readonly success: false
      readonly error: Error
    }

function validateTextValue(value: unknown): TextValueValidationResult {
  if (
    typeof value === "object" &&
    value !== null &&
    "value" in value &&
    typeof value.value === "string"
  ) {
    return {
      success: true,
      value: {
        value: value.value,
      },
    }
  }

  return {
    success: false,
    error: new Error("Expected an object with a string value."),
  }
}

const textValueJsonSchema = jsonSchema<{ value: string }>(
  {
    type: "object",
    properties: {
      value: {
        type: "string",
      },
    },
    required: ["value"],
    additionalProperties: false,
  },
  {
    validate: validateTextValue,
  }
)

const lazyTextValueJsonSchema = () => textValueJsonSchema

const standardTextValueSchema: ToolSchema<{ value: string }> = {
  "~standard": {
    version: 1,
    vendor: "tools-test",
    validate: (value: unknown) => {
      const result = validateTextValue(value)

      if (result.success) {
        return {
          value: result.value,
        }
      }

      return {
        issues: [
          {
            message: result.error.message,
          },
        ],
      }
    },
    jsonSchema: {
      input: () => ({
        additionalProperties: false,
        properties: {
          value: {
            type: "string",
          },
        },
        required: ["value"],
        type: "object",
      }),
      output: () => ({
        additionalProperties: false,
        properties: {
          value: {
            type: "string",
          },
        },
        required: ["value"],
        type: "object",
      }),
    },
  },
}

describe("tools", () => {
  it.effect("defines descriptors with safe defaults", () =>
    Effect.sync(() => {
      const tool = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })

      assert.deepStrictEqual(describeTool(tool), {
        description: null,
        id: "documents.parse",
        needsApproval: false,
        requiredActionIds: [],
        requiredPermissions: [],
        strict: false,
        toolName: "documents_parse",
      })
    })
  )

  it("keeps verified authorization handoff data on tool execution contexts", () => {
    const context = buildToolExecutionContext({
      authorization: {
        actor: {
          agentRunId: "agent_run_1",
          organizationId: "org_123",
          type: "agent",
          workspaceId: "workspace_123",
        },
        allowedActionIds: ["exports.create"],
        permissionGrants: [{ permissions: ["create"], resource: "export_artifact" }],
      },
    })

    assert.deepStrictEqual(context.authorization, {
      actor: {
        agentRunId: "agent_run_1",
        organizationId: "org_123",
        type: "agent",
        workspaceId: "workspace_123",
      },
      allowedActionIds: ["exports.create"],
      permissionGrants: [{ permissions: ["create"], resource: "export_artifact" }],
    })
  })

  it.effect("supports AI SDK tool metadata", () =>
    Effect.sync(() => {
      const tool = defineTool({
        id: "documents.parse-file",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        needsApproval: true,
        strict: true,
        toolName: "parseDocument",
        executeEffect: ({ input }) => Effect.succeed(input),
      })

      assert.strictEqual(createToolName("documents.parse-file"), "documents_parse_file")
      assert.deepStrictEqual(describeTool(tool), {
        description: null,
        id: "documents.parse-file",
        needsApproval: true,
        requiredActionIds: [],
        requiredPermissions: [],
        strict: true,
        toolName: "parseDocument",
      })
    })
  )

  it.effect("supports AI SDK flexible schemas with runtime validation", () =>
    Effect.gen(function* () {
      const tool = defineTool({
        id: "documents.extract",
        inputSchema: textValueJsonSchema,
        outputSchema: textValueJsonSchema,
        executeEffect: ({ input }) =>
          Effect.succeed({
            value: input.value.toUpperCase(),
          }),
      })

      const output = yield* executeToolEffect(tool, {
        context: buildToolExecutionContext(),
        input: {
          value: "policy",
        },
      })

      assert.deepStrictEqual(output, {
        value: "POLICY",
      })
    })
  )

  it.effect("supports AI SDK lazy schema forms with runtime validation", () =>
    Effect.gen(function* () {
      const tool = defineTool({
        id: "documents.lazy_extract",
        inputSchema: lazyTextValueJsonSchema,
        outputSchema: lazyTextValueJsonSchema,
        executeEffect: ({ input }) =>
          Effect.succeed({
            value: input.value.toUpperCase(),
          }),
      })

      const output = yield* executeToolEffect(tool, {
        context: buildToolExecutionContext(),
        input: {
          value: "policy",
        },
      })

      assert.deepStrictEqual(output, {
        value: "POLICY",
      })
    })
  )

  it.effect("supports standard-schema forms with runtime validation", () =>
    Effect.gen(function* () {
      const tool = defineTool({
        id: "documents.standard_extract",
        inputSchema: standardTextValueSchema,
        outputSchema: standardTextValueSchema,
        executeEffect: ({ input }) =>
          Effect.succeed({
            value: input.value.toUpperCase(),
          }),
      })

      const output = yield* executeToolEffect(tool, {
        context: buildToolExecutionContext(),
        input: {
          value: "policy",
        },
      })

      assert.deepStrictEqual(output, {
        value: "POLICY",
      })
    })
  )

  it.effect("maps async schema validation failures to typed tool errors", () =>
    Effect.gen(function* () {
      const tool = defineTool({
        id: "documents.async_extract",
        inputSchema: z.object({
          value: z.string().refine(async (value) => value === "policy", {
            message: "Expected policy.",
          }),
        }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })

      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: buildToolExecutionContext(),
          input: {
            value: "questionnaire",
          },
        })
      )

      assert.instanceOf(error, ToolInputValidationError)
      assert.strictEqual(error.toolId, "documents.async_extract")
      assert.match(error.reason, /Expected policy/)
    })
  )

  it.effect("preserves typed domain failures for direct tool execution", () =>
    Effect.gen(function* () {
      const tool = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: () => Effect.fail(new TestToolDomainError()),
      })
      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: buildToolExecutionContext(),
          input: {
            value: "policy",
          },
        })
      )

      assert.instanceOf(error, TestToolDomainError)
    })
  )

  it.effect("validates input before execution", () =>
    Effect.gen(function* () {
      const tool = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: ({ input }) => Effect.succeed(input),
      })
      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: buildToolExecutionContext(),
          input: {
            value: 123,
          },
        })
      )

      assert.instanceOf(error, ToolInputValidationError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("validates tool output", () =>
    Effect.gen(function* () {
      const invalidOutput: unknown = {
        value: 123,
      }
      const tool = defineTool({
        id: "documents.parse",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
        executeEffect: () => Effect.succeed(invalidOutput),
      })
      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: buildToolExecutionContext(),
          input: {
            value: "policy",
          },
        })
      )

      assert.instanceOf(error, ToolOutputValidationError)
      assert.strictEqual(error.toolId, "documents.parse")
    })
  )

  it.effect("wraps domain failures for dynamic registered execution", () =>
    Effect.gen(function* () {
      const tool = createRegisteredTool(
        defineTool({
          id: "documents.parse",
          inputSchema: z.object({ value: z.string() }),
          outputSchema: z.object({ value: z.string() }),
          executeEffect: () => Effect.fail(new TestToolDomainError()),
        })
      )
      const error = yield* Effect.flip(
        tool.executeEffect({
          context: buildToolExecutionContext(),
          input: {
            value: "policy",
          },
        })
      )

      assert.instanceOf(error, ToolExecutionError)
      assert.strictEqual(error.toolId, "documents.parse")
      assert.instanceOf(error.cause, TestToolDomainError)
    })
  )

  it.effect("evaluates dynamic approval through the registered definition", () =>
    Effect.gen(function* () {
      let policyEvaluationCount = 0
      const tool = createRegisteredTool(
        defineTool({
          id: "billing.charge",
          inputSchema: z.object({ amount: z.number() }),
          needsApproval: ({ amount }) => {
            policyEvaluationCount += 1
            return amount >= 100
          },
          outputSchema: z.object({ charged: z.boolean() }),
          executeEffect: () => Effect.succeed({ charged: true }),
        })
      )
      const context = buildToolExecutionContext()
      const lowValueExecution = yield* tool.prepareExecutionEffect({
        context,
        input: { amount: 99 },
        messages: [],
        toolCallId: "tool_call_low_value",
      })
      const highValueExecution = yield* tool.prepareExecutionEffect({
        context,
        input: { amount: 100 },
        messages: [],
        toolCallId: "tool_call_high_value",
      })
      const preservedLowValueExecution = yield* tool.prepareExecutionEffect({
        context,
        input: { amount: 100 },
        messages: [],
        preserveApprovalRequired: false,
        toolCallId: "tool_call_preserved_low_value",
      })
      const preservedHighValueExecution = yield* tool.prepareExecutionEffect({
        context,
        input: { amount: 0 },
        messages: [],
        preserveApprovalRequired: true,
        toolCallId: "tool_call_preserved_high_value",
      })

      assert.isFalse(lowValueExecution.approvalRequired)
      assert.deepStrictEqual(lowValueExecution.preparedInput, { amount: 99 })
      assert.isTrue(highValueExecution.approvalRequired)
      assert.deepStrictEqual(highValueExecution.preparedInput, { amount: 100 })
      assert.isFalse(preservedLowValueExecution.approvalRequired)
      assert.isTrue(preservedHighValueExecution.approvalRequired)
      assert.strictEqual(policyEvaluationCount, 2)
    })
  )
})
