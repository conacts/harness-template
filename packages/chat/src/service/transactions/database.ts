import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import { DatabaseTransactionError, runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { ChatRepositoryError } from "../../errors.js"
import { createDrizzleChatRepository } from "../../repository/drizzle.js"
import type { RunChatLifecycleTransactionEffect } from "./types.js"

export function createDatabaseChatLifecycleTransactionRunner(): RunChatLifecycleTransactionEffect {
  return (run) =>
    runDatabaseTransactionEffect((transaction) =>
      run({
        auditService: createAuditService({
          getRepository: () => createDrizzleAuditEventRepository(transaction),
        }),
        repository: createDrizzleChatRepository(transaction),
      })
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof DatabaseTransactionError
          ? new ChatRepositoryError({
              cause,
              operation: "runChatLifecycleTransaction",
            })
          : cause
      )
    )
}
