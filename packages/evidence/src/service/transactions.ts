import {
  createAuditService,
  createDrizzleAuditEventRepository,
  type AuditService,
} from "@repo/audit"
import { DatabaseTransactionError } from "@repo/db"
import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"

import { EvidenceRepositoryError } from "../errors.js"
import { createDrizzleEvidenceRepository, type EvidenceRepository } from "../repository/index.js"

type EvidenceLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: EvidenceRepository
}

export type RunEvidenceLifecycleTransactionEffect = <A, E>(
  run: (repositories: EvidenceLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | EvidenceRepositoryError>

type CreateEvidenceLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<EvidenceRepository, EvidenceRepositoryError>
  readonly useDefaultTransaction: boolean
}

export function createEvidenceLifecycleTransactionRunner(
  input: CreateEvidenceLifecycleTransactionRunnerInput
): RunEvidenceLifecycleTransactionEffect {
  if (!input.useDefaultTransaction) {
    return (run) =>
      Effect.gen(function* () {
        const repository = yield* input.resolveRepositoryEffect()

        return yield* run({
          auditService: input.auditService,
          repository,
        })
      })
  }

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
