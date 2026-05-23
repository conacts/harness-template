import { createDatabaseExportsLifecycleTransactionRunner } from "./database.js"
import { createDirectExportsLifecycleTransactionRunner } from "./direct.js"
import type {
  ExportsLifecycleTransactionRunnerInput,
  RunExportsLifecycleTransactionEffect,
} from "./types.js"

export function createExportsLifecycleTransactionRunner(
  input: ExportsLifecycleTransactionRunnerInput
): RunExportsLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseExportsLifecycleTransactionRunner()
  }

  return createDirectExportsLifecycleTransactionRunner(input)
}
