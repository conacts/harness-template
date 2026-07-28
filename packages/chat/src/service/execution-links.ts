import { Effect } from "effect"

import { ChatInputError, ChatRepositoryError, type ChatServiceError } from "../errors.js"

export type ChatExecutionLinkValidationInput = {
  readonly agentRunId: string | null
  readonly aiGenerationId: string | null
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type ChatAiGenerationReader = {
  readonly validateGenerationScopeEffect: (input: {
    readonly generationId: string
    readonly organizationId: string
    readonly workspaceId: string | null
  }) => Effect.Effect<void, { readonly _tag: string }>
}

export type ChatAgentRunTarget = {
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type ChatAgentRunReader = {
  readonly getAgentRunTargetEffect: (input: {
    readonly agentRunId: string
    readonly organizationId: string
  }) => Effect.Effect<ChatAgentRunTarget | null, unknown>
}

export type ChatExecutionLinkValidator = {
  readonly validateEffect: (
    input: ChatExecutionLinkValidationInput
  ) => Effect.Effect<void, ChatServiceError>
}

export type CreateChatExecutionLinkValidatorOptions = {
  readonly agentRuns?: ChatAgentRunReader
  readonly aiGenerations?: ChatAiGenerationReader
}

export function createChatExecutionLinkValidator(
  options: CreateChatExecutionLinkValidatorOptions = {}
): ChatExecutionLinkValidator {
  const validateEffect = Effect.fn("chat.executionLinks.validate")(function* (
    input: ChatExecutionLinkValidationInput
  ) {
    if (input.aiGenerationId !== null && input.aiGenerationId.length > 0) {
      if (!options.aiGenerations) {
        return yield* missingReaderEffect("aiGenerationId")
      }

      yield* options.aiGenerations
        .validateGenerationScopeEffect({
          generationId: input.aiGenerationId,
          organizationId: input.organizationId,
          workspaceId: input.workspaceId,
        })
        .pipe(
          Effect.mapError((error) =>
            error._tag === "AiGenerationNotFoundError"
              ? invalidExecutionLink("aiGenerationId")
              : validationFailure("validateAiGenerationScope", error)
          )
        )
    }

    if (input.agentRunId !== null && input.agentRunId.length > 0) {
      if (!options.agentRuns) {
        return yield* missingReaderEffect("agentRunId")
      }

      const target = yield* options.agentRuns
        .getAgentRunTargetEffect({
          agentRunId: input.agentRunId,
          organizationId: input.organizationId,
        })
        .pipe(Effect.mapError((error) => validationFailure("validateAgentRunScope", error)))

      if (
        !target ||
        target.organizationId !== input.organizationId ||
        target.workspaceId !== input.workspaceId
      ) {
        return yield* Effect.fail(invalidExecutionLink("agentRunId"))
      }
    }
  })

  return { validateEffect }
}

function missingReaderEffect(
  field: "agentRunId" | "aiGenerationId"
): Effect.Effect<never, ChatRepositoryError> {
  return Effect.fail(
    validationFailure(
      field === "aiGenerationId" ? "resolveAiGenerationScopeReader" : "resolveAgentRunScopeReader",
      new Error(`No owner reader is configured for ${field}.`)
    )
  )
}

function invalidExecutionLink(field: "agentRunId" | "aiGenerationId"): ChatInputError {
  return new ChatInputError({
    field,
    message: `Chat ${field} must reference a record in the chat organization and exact workspace scope.`,
  })
}

function validationFailure(operation: string, cause: unknown): ChatRepositoryError {
  return new ChatRepositoryError({
    cause,
    operation,
  })
}
