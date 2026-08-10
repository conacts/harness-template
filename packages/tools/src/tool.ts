import { Effect } from "effect"
import type { FlexibleSchema, ModelMessage, Tool } from "ai"

import {
  ToolExecutionError,
  ToolInputValidationError,
  ToolOutputValidationError,
  isToolPrimitiveError,
  type ToolsServiceError,
} from "./errors.js"

export type ToolActor = {
  readonly id?: string
  readonly type: "agent" | "api_key" | "system" | "user" | "workflow"
}

export type ToolAccessActorInput = {
  readonly agentProfileId?: string | null
  readonly agentRunId?: string | null
  readonly apiKeyId?: string | null
  readonly configId?: string | null
  readonly environment?: string | null
  readonly organizationId?: string | null
  readonly systemId?: string | null
  readonly type: string
  readonly userId?: string | null
  readonly workflowId?: string | null
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
}

export type ToolAccessAuthorization = {
  readonly actor: ToolAccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly ToolPermissionRequirement[]
}

export type ToolExecutionContext = {
  readonly actor?: ToolActor
  readonly agentRunId?: string | null
  readonly authorization?: ToolAccessAuthorization | null
  readonly chatId?: string | null
  readonly correlationId?: string | null
  readonly idempotencyKey?: string | null
  readonly messageId?: string | null
  readonly organizationId: string
  readonly requestId?: string | null
  readonly workspaceId?: string | null
  readonly workflowRunId?: string | null
}

export type ToolExecutionRequest<TInput> = {
  readonly context: ToolExecutionContext
  readonly input: TInput
}

export type ToolApprovalOptions = {
  readonly context: ToolExecutionContext
  readonly messages: ModelMessage[]
  readonly toolCallId: string
}

export type ToolApprovalInput<TInput> = [TInput] extends [never] ? unknown : TInput

export type ToolNeedsApproval<TInput> =
  | boolean
  | ((
      input: ToolApprovalInput<TInput>,
      options: ToolApprovalOptions
    ) => boolean | PromiseLike<boolean>)

export type ToolPermissionRequirement = {
  readonly permissions: readonly string[]
  readonly resource: string
}

export type ToolSchema<TValue> = FlexibleSchema<TValue>

export type ToolAiSdkOptions<TInput, TOutput> = Pick<
  Tool<TInput, TOutput>,
  | "inputExamples"
  | "onInputAvailable"
  | "onInputDelta"
  | "onInputStart"
  | "providerOptions"
  | "toModelOutput"
>

export type ToolDefinition<TInput, TOutput, TError = never> = ToolAiSdkOptions<TInput, TOutput> & {
  readonly description?: string
  readonly executeEffect: (request: ToolExecutionRequest<TInput>) => Effect.Effect<TOutput, TError>
  readonly id: string
  readonly inputSchema: ToolSchema<TInput>
  readonly needsApproval: ToolNeedsApproval<TInput>
  readonly outputSchema: ToolSchema<TOutput>
  readonly requiredActionIds: readonly string[]
  readonly requiredPermissions: readonly ToolPermissionRequirement[]
  readonly strict: boolean
  readonly toolName: string
}

export type DefineToolInput<TInput, TOutput, TError = never> = ToolAiSdkOptions<TInput, TOutput> & {
  readonly description?: string
  readonly executeEffect: (request: ToolExecutionRequest<TInput>) => Effect.Effect<TOutput, TError>
  readonly id: string
  readonly inputSchema: ToolSchema<TInput>
  readonly needsApproval?: ToolNeedsApproval<TInput>
  readonly outputSchema: ToolSchema<TOutput>
  readonly requiredActionIds?: readonly string[]
  readonly requiredPermissions?: readonly ToolPermissionRequirement[]
  readonly strict?: boolean
  readonly toolName?: string
}

export type ToolDescriptor = {
  readonly description: string | null
  readonly id: string
  readonly needsApproval: boolean | "dynamic"
  readonly requiredActionIds: readonly string[]
  readonly requiredPermissions: readonly ToolPermissionRequirement[]
  readonly strict: boolean
  readonly toolName: string
}

export type RegisteredTool<TOutput = unknown> = {
  readonly descriptor: ToolDescriptor
  readonly executeEffect: (
    request: ToolExecutionRequest<unknown>
  ) => Effect.Effect<TOutput, ToolsServiceError>
  readonly inputSchema: unknown
  readonly outputSchema: unknown
  readonly prepareExecutionEffect: (
    request: PrepareRegisteredToolExecutionRequest
  ) => Effect.Effect<PreparedRegisteredToolExecution<TOutput>, ToolsServiceError>
}

export type PrepareRegisteredToolExecutionRequest = ToolApprovalOptions & {
  readonly input: unknown
  readonly preserveApprovalRequired?: boolean
}

export type PreparedRegisteredToolExecution<TOutput> = {
  readonly approvalRequired: boolean
  readonly executeEffect: Effect.Effect<TOutput, ToolsServiceError>
}

export function defineTool<TInput, TOutput, TError = never>(
  input: DefineToolInput<TInput, TOutput, TError>
): ToolDefinition<TInput, TOutput, TError> {
  return {
    description: input.description,
    executeEffect: input.executeEffect,
    id: input.id,
    inputExamples: input.inputExamples,
    inputSchema: input.inputSchema,
    needsApproval: input.needsApproval ?? false,
    onInputAvailable: input.onInputAvailable,
    onInputDelta: input.onInputDelta,
    onInputStart: input.onInputStart,
    outputSchema: input.outputSchema,
    providerOptions: input.providerOptions,
    requiredActionIds: input.requiredActionIds ?? [],
    requiredPermissions: input.requiredPermissions ?? [],
    strict: input.strict ?? false,
    toModelOutput: input.toModelOutput,
    toolName: input.toolName ?? createToolName(input.id),
  }
}

export function describeTool<TInput, TOutput, TError>(
  tool: Pick<
    ToolDefinition<TInput, TOutput, TError>,
    | "description"
    | "id"
    | "needsApproval"
    | "requiredActionIds"
    | "requiredPermissions"
    | "strict"
    | "toolName"
  >
): ToolDescriptor {
  return {
    description: tool.description ?? null,
    id: tool.id,
    needsApproval: typeof tool.needsApproval === "function" ? "dynamic" : tool.needsApproval,
    requiredActionIds: tool.requiredActionIds,
    requiredPermissions: tool.requiredPermissions,
    strict: tool.strict,
    toolName: tool.toolName,
  }
}

export function createToolName(toolId: string): string {
  return toolId.replaceAll(".", "_").replaceAll("-", "_")
}

export function createRegisteredTool<TInput, TOutput, TError = never>(
  tool: ToolDefinition<TInput, TOutput, TError>
): RegisteredTool<TOutput> {
  return {
    descriptor: describeTool(tool),
    executeEffect: (request) => wrapRegisteredToolExecution(tool, executeToolEffect(tool, request)),
    inputSchema: tool.inputSchema,
    outputSchema: tool.outputSchema,
    prepareExecutionEffect: (request) => prepareRegisteredToolExecutionEffect(tool, request),
  }
}

function prepareRegisteredToolExecutionEffect<TInput, TOutput, TError>(
  tool: ToolDefinition<TInput, TOutput, TError>,
  request: PrepareRegisteredToolExecutionRequest
): Effect.Effect<PreparedRegisteredToolExecution<TOutput>, ToolsServiceError> {
  return Effect.gen(function* () {
    const input = yield* parseToolInputEffect(tool, request.input)
    const needsApproval = tool.needsApproval
    const approvalRequired =
      request.preserveApprovalRequired !== undefined
        ? request.preserveApprovalRequired
        : typeof needsApproval === "function"
          ? yield* Effect.tryPromise({
              try: () =>
                Promise.resolve(
                  needsApproval(input as ToolApprovalInput<TInput>, {
                    context: request.context,
                    messages: request.messages,
                    toolCallId: request.toolCallId,
                  })
                ),
              catch: (cause) =>
                new ToolExecutionError({
                  cause,
                  toolId: tool.id,
                }),
            })
          : needsApproval

    return {
      approvalRequired,
      executeEffect: wrapRegisteredToolExecution(
        tool,
        executePreparedToolEffect(tool, {
          context: request.context,
          input,
        })
      ),
    }
  })
}

function wrapRegisteredToolExecution<TInput, TOutput, TError>(
  tool: ToolDefinition<TInput, TOutput, TError>,
  effect: Effect.Effect<TOutput, ToolInputValidationError | ToolOutputValidationError | TError>
): Effect.Effect<TOutput, ToolsServiceError> {
  return effect.pipe(
    Effect.mapError((error) =>
      isToolPrimitiveError(error)
        ? error
        : new ToolExecutionError({
            cause: error,
            toolId: tool.id,
          })
    )
  )
}

export function executeToolEffect<TInput, TOutput, TError = never>(
  tool: ToolDefinition<TInput, TOutput, TError>,
  request: ToolExecutionRequest<unknown>
): Effect.Effect<TOutput, ToolInputValidationError | ToolOutputValidationError | TError> {
  return Effect.gen(function* () {
    const input = yield* parseToolInputEffect(tool, request.input)

    return yield* executePreparedToolEffect(tool, {
      context: request.context,
      input,
    })
  })
}

function executePreparedToolEffect<TInput, TOutput, TError>(
  tool: ToolDefinition<TInput, TOutput, TError>,
  request: ToolExecutionRequest<TInput>
): Effect.Effect<TOutput, ToolOutputValidationError | TError> {
  return Effect.gen(function* () {
    const output = yield* tool.executeEffect(request)

    return yield* validateToolOutputEffect(tool, output)
  })
}

const parseToolInputEffect = Effect.fn("tools.tool.parseInput")(function* <TInput>(
  tool: Pick<ToolDefinition<TInput, unknown>, "id" | "inputSchema">,
  value: unknown
) {
  return yield* validateToolSchemaEffect(tool.inputSchema, value).pipe(
    Effect.mapError(
      (reason) =>
        new ToolInputValidationError({
          toolId: tool.id,
          reason,
        })
    )
  )
})

export const validateToolOutputEffect = Effect.fn("tools.tool.validateOutput")(function* <TOutput>(
  tool: Pick<ToolDefinition<unknown, TOutput>, "id" | "outputSchema">,
  value: unknown
) {
  return yield* validateToolSchemaEffect(tool.outputSchema, value).pipe(
    Effect.mapError(
      (reason) =>
        new ToolOutputValidationError({
          toolId: tool.id,
          reason,
        })
    )
  )
})

type SchemaValidationSuccess<TValue> = {
  readonly success: true
  readonly value: TValue
}

type SchemaValidationFailure = {
  readonly error: unknown
  readonly success: false
}

type RuntimeValidatableSchema<TValue> = {
  readonly validate: (
    value: unknown
  ) =>
    | PromiseLike<SchemaValidationSuccess<TValue> | SchemaValidationFailure>
    | SchemaValidationSuccess<TValue>
    | SchemaValidationFailure
}

type StandardSchemaValidationSuccess<TValue> = {
  readonly issues?: undefined
  readonly value: TValue
}

type StandardSchemaValidationFailure = {
  readonly issues: readonly { readonly message: string }[]
}

type StandardSchema<TValue> = {
  readonly "~standard": {
    readonly validate: (
      value: unknown
    ) =>
      | PromiseLike<StandardSchemaValidationSuccess<TValue> | StandardSchemaValidationFailure>
      | StandardSchemaValidationSuccess<TValue>
      | StandardSchemaValidationFailure
  }
}

type SafeParseSuccess<TValue> = {
  readonly data: TValue
  readonly success: true
}

type SafeParseFailure = {
  readonly error: unknown
  readonly success: false
}

type SafeParsableSchema<TValue> = {
  readonly safeParse: (value: unknown) => SafeParseSuccess<TValue> | SafeParseFailure
}

type AsyncSafeParsableSchema<TValue> = {
  readonly safeParseAsync: (
    value: unknown
  ) => PromiseLike<SafeParseSuccess<TValue> | SafeParseFailure>
}

function validateToolSchemaEffect<TValue>(
  schema: ToolSchema<TValue>,
  value: unknown
): Effect.Effect<TValue, string> {
  return Effect.gen(function* () {
    if (typeof schema === "function") {
      return yield* validateToolSchemaEffect(schema(), value)
    }

    if (isAsyncSafeParsableSchema(schema)) {
      const result = yield* Effect.tryPromise({
        try: () => Promise.resolve(schema.safeParseAsync(value)),
        catch: getValidationErrorMessage,
      })

      if (result.success) {
        return result.data
      }

      return yield* Effect.fail(getValidationErrorMessage(result.error))
    }

    if (isSafeParsableSchema(schema)) {
      const result = yield* Effect.try({
        try: () => schema.safeParse(value),
        catch: getValidationErrorMessage,
      })

      if (result.success) {
        return result.data
      }

      return yield* Effect.fail(getValidationErrorMessage(result.error))
    }

    if (isRuntimeValidatableSchema(schema)) {
      const result = yield* Effect.tryPromise({
        try: () => Promise.resolve(schema.validate(value)),
        catch: getValidationErrorMessage,
      })

      if (result.success) {
        return result.value
      }

      return yield* Effect.fail(getValidationErrorMessage(result.error))
    }

    if (isStandardSchema(schema)) {
      const result = yield* Effect.tryPromise({
        try: () => Promise.resolve(schema["~standard"].validate(value)),
        catch: getValidationErrorMessage,
      })

      if ("value" in result) {
        return result.value
      }

      return yield* Effect.fail(getStandardSchemaIssuesMessage(result.issues))
    }

    return yield* Effect.fail("Tool schema must include runtime validation for direct execution.")
  })
}

function isAsyncSafeParsableSchema<TValue>(
  schema: ToolSchema<TValue>
): schema is ToolSchema<TValue> & AsyncSafeParsableSchema<TValue> {
  return typeof getObjectProperty(schema, "safeParseAsync") === "function"
}

function isSafeParsableSchema<TValue>(
  schema: ToolSchema<TValue>
): schema is ToolSchema<TValue> & SafeParsableSchema<TValue> {
  return typeof getObjectProperty(schema, "safeParse") === "function"
}

function isRuntimeValidatableSchema<TValue>(
  schema: ToolSchema<TValue>
): schema is ToolSchema<TValue> & RuntimeValidatableSchema<TValue> {
  return typeof getObjectProperty(schema, "validate") === "function"
}

function isStandardSchema<TValue>(
  schema: ToolSchema<TValue>
): schema is ToolSchema<TValue> & StandardSchema<TValue> {
  return typeof getObjectProperty(schema, "~standard") === "object"
}

function getObjectProperty(value: unknown, key: string): unknown {
  if ((typeof value !== "object" && typeof value !== "function") || value === null) {
    return undefined
  }

  return Reflect.get(value, key)
}

function getStandardSchemaIssuesMessage(
  issues: readonly { readonly message: string }[] | undefined
): string {
  const firstIssue = issues?.[0]

  return firstIssue?.message ?? "Schema validation failed."
}

function getValidationErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  const message = getObjectProperty(error, "message")

  if (typeof message === "string" && message) {
    return message
  }

  return "Schema validation failed."
}
