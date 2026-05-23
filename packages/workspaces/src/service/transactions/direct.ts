import { Effect } from "effect"

import type {
  DirectWorkspacesLifecycleTransactionRunnerInput,
  RunWorkspacesLifecycleTransactionEffect,
} from "./types.js"

export function createDirectWorkspacesLifecycleTransactionRunner(
  input: DirectWorkspacesLifecycleTransactionRunnerInput
): RunWorkspacesLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
