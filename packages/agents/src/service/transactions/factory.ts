import { createDatabaseAgentsLifecycleTransactionRunner } from "./database.js"
import { createDirectAgentsLifecycleTransactionRunner } from "./direct.js"
import type {
  AgentsLifecycleTransactionRunnerInput,
  RunAgentsLifecycleTransactionEffect,
} from "./types.js"

export function createAgentsLifecycleTransactionRunner(
  input: AgentsLifecycleTransactionRunnerInput
): RunAgentsLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseAgentsLifecycleTransactionRunner()
  }

  return createDirectAgentsLifecycleTransactionRunner(input)
}
