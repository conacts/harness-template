import { createDatabaseConnectorLifecycleTransactionRunner } from "./database.js"
import { createDirectConnectorLifecycleTransactionRunner } from "./direct.js"
import type {
  ConnectorLifecycleTransactionRunnerInput,
  RunConnectorLifecycleTransactionEffect,
} from "./types.js"

export function createConnectorLifecycleTransactionRunner(
  input: ConnectorLifecycleTransactionRunnerInput
): RunConnectorLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseConnectorLifecycleTransactionRunner()
    case "direct":
      return createDirectConnectorLifecycleTransactionRunner(input)
  }
}
