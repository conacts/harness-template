import { Effect } from "effect"

import type {
  DirectConnectorLifecycleTransactionRunnerInput,
  RunConnectorLifecycleTransactionEffect,
} from "./types.js"

export function createDirectConnectorLifecycleTransactionRunner(
  input: DirectConnectorLifecycleTransactionRunnerInput
): RunConnectorLifecycleTransactionEffect {
  return (run) =>
    Effect.gen(function* () {
      const repository = yield* input.resolveRepositoryEffect()

      return yield* run({
        auditService: input.auditService,
        repository,
      })
    })
}
