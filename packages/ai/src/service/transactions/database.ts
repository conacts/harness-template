import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { AiRepositoryError } from "../../errors.js"
import { createDrizzleAiGenerationRepository } from "../../repository.js"
import type { RunAiLifecycleTransactionEffect } from "./types.js"

export function createDatabaseAiLifecycleTransactionRunner(): RunAiLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleAiGenerationRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new AiRepositoryError({
              cause,
              operation: "runAiLifecycleTransaction",
            })
          : cause
      )
    )
}
