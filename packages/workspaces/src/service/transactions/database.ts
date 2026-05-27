import {
  createAuditService,
  createDrizzleAuditEventRepository,
  type AuditService,
} from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { WorkspaceRepositoryError } from "../../errors.js"
import { createDrizzleWorkspaceOutboxRepository } from "../../queues/outbox.js"
import { createDrizzleWorkspaceRepository } from "../../repository.js"
import type { RunWorkspacesLifecycleTransactionEffect } from "./types.js"

type DatabaseWorkspacesLifecycleTransactionRunnerOptions = {
  readonly auditService?: AuditService
}

export function createDatabaseWorkspacesLifecycleTransactionRunner(
  options: DatabaseWorkspacesLifecycleTransactionRunnerOptions = {}
): RunWorkspacesLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService:
          options.auditService ??
          createAuditService({
            getRepository: () => createDrizzleAuditEventRepository(transaction),
          }),
        outboxRepository: createDrizzleWorkspaceOutboxRepository(transaction),
        repository: createDrizzleWorkspaceRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new WorkspaceRepositoryError({
              cause,
              operation: "runWorkspacesLifecycleTransaction",
            })
          : cause
      )
    )
}
