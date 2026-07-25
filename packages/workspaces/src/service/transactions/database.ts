import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { WorkspaceRepositoryError } from "../../errors.js"
import { createDrizzleWorkspaceOutboxRepository } from "../../queues/outbox.js"
import { createDrizzleWorkspaceRepository } from "../../repository.js"
import type { RunWorkspacesLifecycleTransactionEffect } from "./types.js"

export function createDatabaseWorkspacesLifecycleTransactionRunner(): RunWorkspacesLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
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
