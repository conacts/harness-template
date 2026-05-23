import { createDatabaseDocumentsLifecycleTransactionRunner } from "./database.js"
import { createDirectDocumentsLifecycleTransactionRunner } from "./direct.js"
import type {
  DocumentsLifecycleTransactionRunnerInput,
  RunDocumentsLifecycleTransactionEffect,
} from "./types.js"

export function createDocumentsLifecycleTransactionRunner(
  input: DocumentsLifecycleTransactionRunnerInput
): RunDocumentsLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseDocumentsLifecycleTransactionRunner()
  }

  return createDirectDocumentsLifecycleTransactionRunner(input)
}
