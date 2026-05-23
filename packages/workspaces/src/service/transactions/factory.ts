import { createDatabaseWorkspacesLifecycleTransactionRunner } from "./database.js"
import { createDirectWorkspacesLifecycleTransactionRunner } from "./direct.js"
import type {
  RunWorkspacesLifecycleTransactionEffect,
  WorkspacesLifecycleTransactionRunnerInput,
} from "./types.js"

export function createWorkspacesLifecycleTransactionRunner(
  input: WorkspacesLifecycleTransactionRunnerInput
): RunWorkspacesLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseWorkspacesLifecycleTransactionRunner({
      auditService: input.auditService,
    })
  }

  return createDirectWorkspacesLifecycleTransactionRunner(input)
}
