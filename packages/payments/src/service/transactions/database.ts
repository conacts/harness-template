import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { PaymentsRepositoryError } from "../../errors.js"
import { createDrizzlePaymentsRepository } from "../../repository/drizzle.js"
import type { RunPaymentsLifecycleTransactionEffect } from "./types.js"

export function createDatabasePaymentsLifecycleTransactionRunner(): RunPaymentsLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzlePaymentsRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new PaymentsRepositoryError({
              cause,
              operation: "runPaymentsLifecycleTransaction",
            })
          : cause
      )
    )
}
