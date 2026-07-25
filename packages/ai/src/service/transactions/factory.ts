import { createDatabaseAiLifecycleTransactionRunner } from "./database.js"
import { createDirectAiLifecycleTransactionRunner } from "./direct.js"
import type { AiLifecycleTransactionRunnerInput, RunAiLifecycleTransactionEffect } from "./types.js"

export function createAiLifecycleTransactionRunner(
  input: AiLifecycleTransactionRunnerInput
): RunAiLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseAiLifecycleTransactionRunner()
    case "direct":
      return createDirectAiLifecycleTransactionRunner(input)
  }
}
