import { createDatabaseAgentsLifecycleTransactionRunner } from "./database.js"
import { createDirectAgentsLifecycleTransactionRunner } from "./direct.js"
import type {
  AgentsLifecycleTransactionRunnerInput,
  RunAgentsLifecycleTransactionEffect,
} from "./types.js"

export function createAgentsLifecycleTransactionRunner(
  input: AgentsLifecycleTransactionRunnerInput
): RunAgentsLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseAgentsLifecycleTransactionRunner()
    case "direct":
      return createDirectAgentsLifecycleTransactionRunner(input)
  }
}
