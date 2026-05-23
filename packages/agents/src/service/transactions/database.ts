import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { AgentsRepositoryError } from "../../errors.js"
import { createDrizzleAgentsRepository } from "../../repository/index.js"
import type { RunAgentsLifecycleTransactionEffect } from "./types.js"

export function createDatabaseAgentsLifecycleTransactionRunner(): RunAgentsLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleAgentsRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new AgentsRepositoryError({
              cause,
              operation: "runAgentsLifecycleTransaction",
            })
          : cause
      )
    )
}
