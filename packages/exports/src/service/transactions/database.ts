import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { ExportRepositoryError } from "../../errors.js"
import { createDrizzleExportsRepository } from "../../repository/drizzle.js"
import type { RunExportsLifecycleTransactionEffect } from "./types.js"

export function createDatabaseExportsLifecycleTransactionRunner(): RunExportsLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleExportsRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new ExportRepositoryError({
              cause,
              operation: "runExportsLifecycleTransaction",
            })
          : cause
      )
    )
}
