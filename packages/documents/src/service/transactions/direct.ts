import { Effect } from "effect"

import type {
  DirectDocumentsLifecycleTransactionRunnerInput,
  RunDocumentsLifecycleTransactionEffect,
} from "./types.js"

export function createDirectDocumentsLifecycleTransactionRunner(
  input: DirectDocumentsLifecycleTransactionRunnerInput
): RunDocumentsLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
