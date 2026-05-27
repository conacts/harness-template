import { createDatabaseConnectorLifecycleTransactionRunner } from "./database.js"
import { createDirectConnectorLifecycleTransactionRunner } from "./direct.js"
import type {
  ConnectorLifecycleTransactionRunnerInput,
  RunConnectorLifecycleTransactionEffect,
} from "./types.js"

export function createConnectorLifecycleTransactionRunner(
  input: ConnectorLifecycleTransactionRunnerInput
): RunConnectorLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseConnectorLifecycleTransactionRunner()
  }

  return createDirectConnectorLifecycleTransactionRunner(input)
}
