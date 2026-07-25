import { createDatabasePaymentsLifecycleTransactionRunner } from "./database.js"
import { createDirectPaymentsLifecycleTransactionRunner } from "./direct.js"
import type {
  PaymentsLifecycleTransactionRunnerInput,
  RunPaymentsLifecycleTransactionEffect,
} from "./types.js"

export function createPaymentsLifecycleTransactionRunner(
  input: PaymentsLifecycleTransactionRunnerInput
): RunPaymentsLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabasePaymentsLifecycleTransactionRunner()
    case "direct":
      return createDirectPaymentsLifecycleTransactionRunner(input)
  }
}
