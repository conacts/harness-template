import { Effect } from "effect"

import type {
  DirectPaymentsLifecycleTransactionRunnerInput,
  RunPaymentsLifecycleTransactionEffect,
} from "./types.js"

export function createDirectPaymentsLifecycleTransactionRunner(
  input: DirectPaymentsLifecycleTransactionRunnerInput
): RunPaymentsLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
