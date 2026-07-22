import { Effect } from "effect"

import { AiGenerationNotFoundError, AiRepositoryError } from "./errors.js"
import {
  createDefaultAiGenerationRepositoryEffect,
  type AiGenerationRepository,
  type AiGenerationScopeInput,
} from "./repository.js"

export type AiGenerationReaderError = AiGenerationNotFoundError | AiRepositoryError

export type AiGenerationReader = {
  readonly validateGenerationScopeEffect: (
    input: AiGenerationScopeInput
  ) => Effect.Effect<void, AiGenerationReaderError>
}

export type CreateAiGenerationReaderOptions = {
  readonly getRepository?: () => AiGenerationRepository | Promise<AiGenerationRepository>
}

export function createAiGenerationReader(
  options: CreateAiGenerationReaderOptions = {}
): AiGenerationReader {
  const getRepository = options.getRepository
  const resolveRepositoryEffect = Effect.fn("ai.generationReader.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultAiGenerationRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "resolveAiGenerationReaderRepository",
        }),
    })
  })

  const validateGenerationScopeEffect = Effect.fn("ai.generationReader.validateScope")(function* (
    input: AiGenerationScopeInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const matchesScope = yield* repository.aiGenerationBelongsToScopeEffect(input)

    if (!matchesScope) {
      return yield* Effect.fail(
        new AiGenerationNotFoundError({
          generationId: input.generationId,
        })
      )
    }
  })

  return {
    validateGenerationScopeEffect,
  }
}
