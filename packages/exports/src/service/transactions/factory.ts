import { createDatabaseExportsLifecycleTransactionRunner } from "./database.js"
import { createDirectExportsLifecycleTransactionRunner } from "./direct.js"
import type {
  ExportsLifecycleTransactionRunnerInput,
  RunExportsLifecycleTransactionEffect,
} from "./types.js"

export function createExportsLifecycleTransactionRunner(
  input: ExportsLifecycleTransactionRunnerInput
): RunExportsLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseExportsLifecycleTransactionRunner()
    case "direct":
      return createDirectExportsLifecycleTransactionRunner(input)
  }
}
