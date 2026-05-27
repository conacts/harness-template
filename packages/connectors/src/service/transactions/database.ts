import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { ConnectorsRepositoryError } from "../../errors.js"
import { createDrizzleConnectorsRepository } from "../../repository/index.js"
import type { RunConnectorLifecycleTransactionEffect } from "./types.js"

export function createDatabaseConnectorLifecycleTransactionRunner(): RunConnectorLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleConnectorsRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new ConnectorsRepositoryError({
              cause,
              operation: "runConnectorLifecycleTransaction",
            })
          : cause
      )
    )
}
