import { Effect } from "effect"

import type {
  DirectAiLifecycleTransactionRunnerInput,
  RunAiLifecycleTransactionEffect,
} from "./types.js"

export function createDirectAiLifecycleTransactionRunner(
  input: DirectAiLifecycleTransactionRunnerInput
): RunAiLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
