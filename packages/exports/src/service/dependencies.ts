import { createAuditService } from "@repo/audit"
import {
  createStorageService,
  type StorageProviderError,
  type StorageService,
} from "@repo/storage/core"
import { Effect } from "effect"

import { ExportRepositoryError } from "../errors.js"
import {
  createDefaultExportsRepositoryEffect,
  type ExportsRepository,
} from "../repository/index.js"
import {
  createExportsLifecycleTransactionRunner,
  type RunExportsLifecycleTransactionEffect,
} from "./transactions/index.js"
import type { CreateExportsServiceOptions, ExportsHealth, ExportsService } from "./types.js"
import {
  createExportSourceResourceValidator,
  type ExportSourceResourceValidator,
} from "./source-resources.js"

export type ExportsServiceDependencies = {
  readonly createId: () => string
  readonly createStorageCleanupRequestId: () => string
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<ExportsRepository, ExportRepositoryError>
  readonly runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect
  readonly sourceResources: ExportSourceResourceValidator
  readonly storageService: StorageService<unknown>
}

export function createExportsServiceDependencies<ProviderError = StorageProviderError>(
  options: CreateExportsServiceOptions<ProviderError> = {}
): ExportsServiceDependencies {
  validateExportsPersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
  const resolveRepositoryEffect = Effect.fn("exports.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultExportsRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "resolveExportsRepository",
        }),
    })
  })
  const runLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createExportsLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createExportsLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveRepositoryEffect,
        })
      case "custom-transaction":
        return createExportsLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()

  return {
    createId: options.createId ?? (() => "export_artifact_" + crypto.randomUUID()),
    createStorageCleanupRequestId:
      options.createStorageCleanupRequestId ??
      (() => "export_storage_cleanup_" + crypto.randomUUID()),
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/exports",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect,
    sourceResources: options.sourceResources ?? createExportSourceResourceValidator(),
    storageService: options.storage ?? createStorageService(),
  }
}

type ExportsPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validateExportsPersistenceOptions(
  options: ExportsPersistenceOptionsValidationInput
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
          "Exports database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Exports direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      if (options.getRepository !== undefined && typeof options.getRepository !== "function") {
        throw new TypeError(
          "Exports direct persistence getRepository must be a repository resolver function."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Exports custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Exports custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Exports custom-transaction persistence requires getRepository for root reads and cleanup persistence outside lifecycle transactions."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Exports persistence mode: ${String(persistenceMode)}.`)
  }
}

export function createCheckHealthEffect(
  dependencies: ExportsServiceDependencies
): ExportsService["checkHealthEffect"] {
  return Effect.fn("exports.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName: dependencies.packageName,
    } satisfies ExportsHealth)
  )
}
