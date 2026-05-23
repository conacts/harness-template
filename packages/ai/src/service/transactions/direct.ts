import { Effect } from "effect"

import type { AiGenerationRepository } from "../../repository.js"
import type {
  DirectAiLifecycleTransactionRunnerInput,
  RunAiLifecycleTransactionEffect,
} from "./types.js"

export function createDirectAiLifecycleTransactionRunner(
  input: DirectAiLifecycleTransactionRunnerInput
): RunAiLifecycleTransactionEffect {
  let resolvedRepository: AiGenerationRepository | null = null

  return (run) =>
    Effect.gen(function* () {
      if (!resolvedRepository) {
        resolvedRepository = yield* input.resolveRepositoryEffect()
      }

      return yield* run({
        auditService: input.auditService,
        repository: resolvedRepository,
      })
    })
}
