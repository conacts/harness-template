import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import { EvidenceRepositoryError } from "../errors.js"
import {
  createDefaultEvidenceRepositoryEffect,
  type EvidenceRepository,
} from "../repository/index.js"
import { createEvidenceCitationId, createEvidenceClaimId } from "./ids.js"
import {
  createEvidenceLifecycleTransactionRunner,
  type RunEvidenceLifecycleTransactionEffect,
} from "./transactions/index.js"
import type { CreateEvidenceServiceOptions, EvidenceHealth, EvidenceService } from "./types.js"

export type EvidenceServiceDependencies = {
  readonly auditService: AuditService
  readonly createCitationId: () => string
  readonly createClaimId: () => string
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<EvidenceRepository, EvidenceRepositoryError>
  readonly runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect
}

export function createEvidenceServiceDependencies(
  options: CreateEvidenceServiceOptions = {}
): EvidenceServiceDependencies {
  const getRepository = options.getRepository

  const auditService = options.audit ?? createAuditService()
  const resolveRepositoryEffect = Effect.fn("evidence.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultEvidenceRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "resolveEvidenceRepository",
        }),
    })
  })

  return {
    auditService,
    createCitationId: options.createCitationId ?? createEvidenceCitationId,
    createClaimId: options.createClaimId ?? createEvidenceClaimId,
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/evidence",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect: createEvidenceLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !options.audit && !getRepository,
    }),
  }
}

export function createCheckHealthEffect(
  dependencies: EvidenceServiceDependencies
): EvidenceService["checkHealthEffect"] {
  return Effect.fn("evidence.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName: dependencies.packageName,
    } satisfies EvidenceHealth)
  )
}
