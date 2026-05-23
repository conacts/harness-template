import { createDatabaseEvidenceLifecycleTransactionRunner } from "./database.js"
import { createDirectEvidenceLifecycleTransactionRunner } from "./direct.js"
import type {
  EvidenceLifecycleTransactionRunnerInput,
  RunEvidenceLifecycleTransactionEffect,
} from "./types.js"

export function createEvidenceLifecycleTransactionRunner(
  input: EvidenceLifecycleTransactionRunnerInput
): RunEvidenceLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseEvidenceLifecycleTransactionRunner()
  }

  return createDirectEvidenceLifecycleTransactionRunner(input)
}
