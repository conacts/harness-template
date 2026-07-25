import { createDatabaseEvidenceLifecycleTransactionRunner } from "./database.js"
import { createDirectEvidenceLifecycleTransactionRunner } from "./direct.js"
import type {
  EvidenceLifecycleTransactionRunnerInput,
  RunEvidenceLifecycleTransactionEffect,
} from "./types.js"

export function createEvidenceLifecycleTransactionRunner(
  input: EvidenceLifecycleTransactionRunnerInput
): RunEvidenceLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseEvidenceLifecycleTransactionRunner()
    case "direct":
      return createDirectEvidenceLifecycleTransactionRunner(input)
  }
}
