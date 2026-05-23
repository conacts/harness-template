import { Effect } from "effect"

import type {
  DirectEvidenceLifecycleTransactionRunnerInput,
  RunEvidenceLifecycleTransactionEffect,
} from "./types.js"

export function createDirectEvidenceLifecycleTransactionRunner(
  input: DirectEvidenceLifecycleTransactionRunnerInput
): RunEvidenceLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
