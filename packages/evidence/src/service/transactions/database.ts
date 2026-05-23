import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { EvidenceRepositoryError } from "../../errors.js"
import { createDrizzleEvidenceRepository } from "../../repository/index.js"
import type { RunEvidenceLifecycleTransactionEffect } from "./types.js"

export function createDatabaseEvidenceLifecycleTransactionRunner(): RunEvidenceLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleEvidenceRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new EvidenceRepositoryError({
              cause,
              operation: "runEvidenceLifecycleTransaction",
            })
          : cause
      )
    )
}
