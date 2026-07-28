import { Effect } from "effect"

import { AgentsInputError, AgentsRepositoryError, type AgentsServiceError } from "../errors.js"

export type AgentAiGenerationReader = {
  readonly validateGenerationScopeEffect: (input: {
    readonly generationId: string
    readonly organizationId: string
    readonly workspaceId: string | null
  }) => Effect.Effect<void, { readonly _tag: string }>
}

export type AgentExecutionLinkValidator = {
  readonly validateAiGenerationEffect: (input: {
    readonly aiGenerationId: string | null
    readonly organizationId: string
    readonly workspaceId: string | null
  }) => Effect.Effect<void, AgentsServiceError>
}

export type CreateAgentExecutionLinkValidatorOptions = {
  readonly aiGenerations?: AgentAiGenerationReader
}

export function createAgentExecutionLinkValidator(
  options: CreateAgentExecutionLinkValidatorOptions = {}
): AgentExecutionLinkValidator {
  const validateAiGenerationEffect = Effect.fn("agents.executionLinks.validateAiGeneration")(
    function* (input: {
      readonly aiGenerationId: string | null
      readonly organizationId: string
      readonly workspaceId: string | null
    }) {
      if (input.aiGenerationId === null || input.aiGenerationId.length === 0) {
        return
      }

      if (!options.aiGenerations) {
        return yield* Effect.fail(
          validationFailure(
            "resolveAiGenerationScopeReader",
            new Error("No AI generation owner reader is configured.")
          )
        )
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
              ? new AgentsInputError({
                  field: "aiGenerationId",
                  message:
                    "Agent aiGenerationId must reference an AI generation in the run organization and exact workspace scope.",
                })
              : validationFailure("validateAiGenerationScope", error)
          )
        )
    }
  )

  return { validateAiGenerationEffect }
}

function validationFailure(operation: string, cause: unknown): AgentsRepositoryError {
  return new AgentsRepositoryError({
    cause,
    operation,
  })
}
