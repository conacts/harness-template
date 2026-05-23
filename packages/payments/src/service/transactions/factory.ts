import { createDatabasePaymentsLifecycleTransactionRunner } from "./database.js"
import { createDirectPaymentsLifecycleTransactionRunner } from "./direct.js"
import type {
  PaymentsLifecycleTransactionRunnerInput,
  RunPaymentsLifecycleTransactionEffect,
} from "./types.js"

export function createPaymentsLifecycleTransactionRunner(
  input: PaymentsLifecycleTransactionRunnerInput
): RunPaymentsLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabasePaymentsLifecycleTransactionRunner()
  }

  return createDirectPaymentsLifecycleTransactionRunner(input)
}
