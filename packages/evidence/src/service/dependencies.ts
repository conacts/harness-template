import { createAuditService } from "@repo/audit"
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
import type {
  CreateEvidenceServiceOptions,
  EvidenceAiGenerationReader,
  EvidenceHealth,
  EvidenceService,
} from "./types.js"

export type EvidenceServiceDependencies = {
  readonly createCitationId: () => string
  readonly createClaimId: () => string
  readonly generationReader: EvidenceAiGenerationReader
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<EvidenceRepository, EvidenceRepositoryError>
  readonly runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect
}

export function createEvidenceServiceDependencies(
  options: CreateEvidenceServiceOptions = {}
): EvidenceServiceDependencies {
  validateEvidencePersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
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
  const runLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createEvidenceLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createEvidenceLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveRepositoryEffect,
        })
      case "custom-transaction":
        return createEvidenceLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()

  return {
    createCitationId: options.createCitationId ?? createEvidenceCitationId,
    createClaimId: options.createClaimId ?? createEvidenceClaimId,
    generationReader: options.generationReader ?? createMissingAiGenerationReader(),
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/evidence",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect,
  }
}

type EvidencePersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validateEvidencePersistenceOptions(
  options: EvidencePersistenceOptionsValidationInput
): void {
  const persistenceMode = options.persistenceMode

  switch (persistenceMode) {
    case undefined:
    case "database":
      if (
        options.audit !== undefined ||
        options.getRepository !== undefined ||
        options.runLifecycleTransactionEffect !== undefined
      ) {
        throw new TypeError(
          "Evidence database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Evidence direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      if (options.getRepository !== undefined && typeof options.getRepository !== "function") {
        throw new TypeError(
          "Evidence direct persistence getRepository must be a repository resolver function."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Evidence custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Evidence custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Evidence custom-transaction persistence requires getRepository for root reads outside lifecycle transactions."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Evidence persistence mode: ${String(persistenceMode)}.`)
  }
}

function createMissingAiGenerationReader(): EvidenceAiGenerationReader {
  return {
    validateGenerationScopeEffect: () =>
      Effect.fail({
        _tag: "EvidenceAiGenerationReaderMissingError",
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
