import { Effect } from "effect"

import {
  recordExportCompletedAuditEffect,
  recordExportCreatedAuditEffect,
  recordExportFailedAuditEffect,
} from "../audit/index.js"
import { ExportNotFoundError } from "../errors.js"
import { getExportArtifactMimeType } from "../exports.js"
import { createCheckHealthEffect, createExportsServiceDependencies } from "./dependencies.js"
import type {
  CompleteExportInput,
  CreateExportInput,
  CreateExportsServiceOptions,
  ExportsService,
  FailExportInput,
  GetExportInput,
  ListExportsInput,
} from "./types.js"
import {
  createDefaultFileName,
  getExportArtifactRecordEffect,
  normalizeByteSizeEffect,
  normalizeDateEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  requireExportArtifactStatusEffect,
} from "./validation.js"

export function createExportsService(options: CreateExportsServiceOptions = {}): ExportsService {
  const dependencies = createExportsServiceDependencies(options)

  const createExportEffect = Effect.fn("exports.service.createExport")(function* (
    input: CreateExportInput
  ) {
    const format = input.format
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const sourceResourceType = yield* normalizeRequiredTextEffect(
      "sourceResource.type",
      input.sourceResource.type
    )
    const sourceResourceId = yield* normalizeRequiredTextEffect(
      "sourceResource.id",
      input.sourceResource.id
    )
    const title = yield* normalizeRequiredTextEffect("title", input.title)
    const createdAt = dependencies.now()
    const fileName =
      input.fileName === undefined
        ? createDefaultFileName(title, format)
        : yield* normalizeRequiredTextEffect("fileName", input.fileName)

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const exportArtifact = yield* repository.createExportArtifactEffect({
          createdAt,
          id: yield* normalizeRequiredTextEffect("id", dependencies.createId()),
          createdByUserId: yield* normalizeOptionalTextEffect(
            "createdByUserId",
            input.createdByUserId
          ),
          fileName,
          format,
          metadataJson: input.metadataJson ?? null,
          mimeType: getExportArtifactMimeType(format),
          organizationId,
          sourceResourceId,
          sourceResourceType,
          title,
          updatedAt: createdAt,
          workspaceId: yield* normalizeOptionalTextEffect("workspaceId", input.workspaceId),
        })

        yield* recordExportCreatedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          exportArtifact,
        })

        return exportArtifact
      })
    )
  })

  const completeExportEffect = Effect.fn("exports.service.completeExport")(function* (
    input: CompleteExportInput
  ) {
    const completedAt = yield* normalizeDateEffect(
      "completedAt",
      input.completedAt ?? dependencies.now()
    )
    const exportArtifactId = yield* normalizeRequiredTextEffect(
      "exportArtifactId",
      input.exportArtifactId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const storageObjectId = yield* normalizeRequiredTextEffect(
      "storageObjectId",
      input.storageObjectId
    )

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const existing = yield* getExportArtifactRecordEffect(repository, {
          exportArtifactId,
          organizationId,
        })

        yield* requireExportArtifactStatusEffect(existing, {
          expected: "pending",
          transition: "complete",
        })

        const exportArtifact = yield* repository.completeExportArtifactEffect({
          byteSize: yield* normalizeByteSizeEffect(input.byteSize),
          checksumSha256: yield* normalizeRequiredTextEffect(
            "checksumSha256",
            input.checksumSha256
          ),
          completedAt,
          exportArtifactId,
          organizationId,
          storageObjectId,
          updatedAt: completedAt,
        })

        if (!exportArtifact) {
          return yield* Effect.fail(new ExportNotFoundError({ exportArtifactId }))
        }

        yield* recordExportCompletedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          exportArtifact,
        })

        return exportArtifact
      })
    )
  })

  const failExportEffect = Effect.fn("exports.service.failExport")(function* (
    input: FailExportInput
  ) {
    const failedAt = yield* normalizeDateEffect("failedAt", input.failedAt ?? dependencies.now())
    const exportArtifactId = yield* normalizeRequiredTextEffect(
      "exportArtifactId",
      input.exportArtifactId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const existing = yield* getExportArtifactRecordEffect(repository, {
          exportArtifactId,
          organizationId,
        })

        yield* requireExportArtifactStatusEffect(existing, {
          expected: "pending",
          transition: "fail",
        })

        const exportArtifact = yield* repository.failExportArtifactEffect({
          errorCode: yield* normalizeOptionalTextEffect("errorCode", input.errorCode),
          errorMessage: yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage),
          exportArtifactId,
          failedAt,
          organizationId,
          updatedAt: failedAt,
        })

        if (!exportArtifact) {
          return yield* Effect.fail(new ExportNotFoundError({ exportArtifactId }))
        }

        yield* recordExportFailedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          exportArtifact,
        })

        return exportArtifact
      })
    )
  })

  const getExportEffect = Effect.fn("exports.service.getExport")(function* (input: GetExportInput) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getExportArtifactRecordEffect(repository, input)
  })

  const listExportsEffect = Effect.fn("exports.service.listExports")(function* (
    input: ListExportsInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const limit = yield* normalizeLimitEffect(input.limit)
    const workspaceId =
      input.workspaceId === undefined
        ? undefined
        : yield* normalizeOptionalTextEffect("workspaceId", input.workspaceId)

    return yield* repository.listExportArtifactsEffect({
      limit,
      organizationId,
      workspaceId,
    })
  })

  return {
    checkHealthEffect: createCheckHealthEffect(dependencies),
    completeExportEffect,
    createExportEffect,
    failExportEffect,
    getExportEffect,
    listExportsEffect,
  }
}
