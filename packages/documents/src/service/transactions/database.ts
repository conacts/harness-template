import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { DocumentsRepositoryError } from "../../errors.js"
import { createDrizzleDocumentsRepository } from "../../repository.js"
import type { RunDocumentsLifecycleTransactionEffect } from "./types.js"

export function createDatabaseDocumentsLifecycleTransactionRunner(): RunDocumentsLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleDocumentsRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new DocumentsRepositoryError({
              cause,
              operation: "runDocumentsLifecycleTransaction",
            })
          : cause
      )
    )
}
