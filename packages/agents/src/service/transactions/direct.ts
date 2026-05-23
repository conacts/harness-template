import { Effect } from "effect"

import type {
  DirectAgentsLifecycleTransactionRunnerInput,
  RunAgentsLifecycleTransactionEffect,
} from "./types.js"

export function createDirectAgentsLifecycleTransactionRunner(
  input: DirectAgentsLifecycleTransactionRunnerInput
): RunAgentsLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
