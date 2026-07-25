import { createDatabaseDocumentsLifecycleTransactionRunner } from "./database.js"
import { createDirectDocumentsLifecycleTransactionRunner } from "./direct.js"
import type {
  DocumentsLifecycleTransactionRunnerInput,
  RunDocumentsLifecycleTransactionEffect,
} from "./types.js"

export function createDocumentsLifecycleTransactionRunner(
  input: DocumentsLifecycleTransactionRunnerInput
): RunDocumentsLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseDocumentsLifecycleTransactionRunner()
    case "direct":
      return createDirectDocumentsLifecycleTransactionRunner(input)
  }
}
