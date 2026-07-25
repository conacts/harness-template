import { createDatabaseWorkspacesLifecycleTransactionRunner } from "./database.js"
import { createDirectWorkspacesLifecycleTransactionRunner } from "./direct.js"
import type {
  RunWorkspacesLifecycleTransactionEffect,
  WorkspacesLifecycleTransactionRunnerInput,
} from "./types.js"

export function createWorkspacesLifecycleTransactionRunner(
  input: WorkspacesLifecycleTransactionRunnerInput
): RunWorkspacesLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseWorkspacesLifecycleTransactionRunner()
    case "direct":
      return createDirectWorkspacesLifecycleTransactionRunner(input)
  }
}
