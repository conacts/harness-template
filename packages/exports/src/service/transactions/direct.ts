import { Effect } from "effect"

import type {
  DirectExportsLifecycleTransactionRunnerInput,
  RunExportsLifecycleTransactionEffect,
} from "./types.js"

export function createDirectExportsLifecycleTransactionRunner(
  input: DirectExportsLifecycleTransactionRunnerInput
): RunExportsLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
