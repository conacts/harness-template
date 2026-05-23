import { createDatabaseAiLifecycleTransactionRunner } from "./database.js"
import { createDirectAiLifecycleTransactionRunner } from "./direct.js"
import type { AiLifecycleTransactionRunnerInput, RunAiLifecycleTransactionEffect } from "./types.js"

export function createAiLifecycleTransactionRunner(
  input: AiLifecycleTransactionRunnerInput
): RunAiLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseAiLifecycleTransactionRunner()
  }

  return createDirectAiLifecycleTransactionRunner(input)
}
