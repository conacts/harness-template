import { createAuditService, type AuditService } from "@repo/audit"
import { createStorageService, type StorageService } from "@repo/storage"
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
  readonly auditService: AuditService
  readonly createId: () => string
  readonly createStorageCleanupRequestId: () => string
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<ExportsRepository, ExportRepositoryError>
  readonly runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect
  readonly sourceResources: ExportSourceResourceValidator
  readonly storageService: StorageService
}

export function createExportsServiceDependencies(
  options: CreateExportsServiceOptions = {}
): ExportsServiceDependencies {
  const getRepository = options.getRepository
  const auditService = options.audit ?? createAuditService()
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

  return {
    auditService,
    createId: options.createId ?? (() => "export_artifact_" + crypto.randomUUID()),
    createStorageCleanupRequestId:
      options.createStorageCleanupRequestId ??
      (() => "export_storage_cleanup_" + crypto.randomUUID()),
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/exports",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect: createExportsLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !options.audit && !getRepository,
    }),
    sourceResources: options.sourceResources ?? createExportSourceResourceValidator(),
    storageService: options.storage ?? createStorageService(),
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
