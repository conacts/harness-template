import { Effect } from "effect"

import type { StorageProviderError } from "@repo/storage/core"

import {
  recordExportCompletedAuditEffect,
  recordExportCreatedAuditEffect,
  recordExportFailedAuditEffect,
} from "../audit/index.js"
import {
  ExportInputError,
  ExportNotFoundError,
  ExportStorageError,
  type ExportsServiceError,
} from "../errors.js"
import type { RenderedExport } from "../renderers/index.js"
import { getExportArtifactMimeType } from "../exports.js"
import type { ExportsRepository } from "../repository/index.js"
import { createCheckHealthEffect, createExportsServiceDependencies } from "./dependencies.js"
import type {
  CompleteExportInput,
  CreateExportInput,
  CreateExportsServiceOptions,
  ExportsService,
  FailExportInput,
  GetExportInput,
  ListExportsInput,
  RenderAndStoreExportInput,
} from "./types.js"
import {
  requireCompleteExportAccessEffect,
  requireCreateExportAccessEffect,
  requireFailExportAccessEffect,
  requireGetExportAccessEffect,
  requireListExportsAccessEffect,
} from "./access.js"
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

export function createExportsService<ProviderError = StorageProviderError>(
  options: CreateExportsServiceOptions<ProviderError> = {}
): ExportsService {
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
    const workspaceId = yield* normalizeOptionalTextEffect("workspaceId", input.workspaceId)
    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()

    yield* requireCreateExportAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository: resolvedRepository,
      workspaceId,
    })

    yield* dependencies.sourceResources.validateEffect({
      authorization: input.authorization,
      organizationId,
      sourceResource: {
        id: sourceResourceId,
        type: sourceResourceType,
      },
      workspaceId,
    })

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        yield* requireWorkspaceOwnedByOrganizationEffect(repository, {
          organizationId,
          workspaceId,
        })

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
          workspaceId,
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
    const exportArtifactId = yield* normalizeRequiredTextEffect(
      "exportArtifactId",
      input.exportArtifactId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const repository = yield* dependencies.resolveRepositoryEffect()
    const existing = yield* getExportArtifactRecordEffect(repository, {
      exportArtifactId,
      organizationId,
    })

    yield* requireCompleteExportAccessEffect({
      authorization: input.authorization,
      exportArtifact: existing,
      organizationId,
      repository,
      workspaceId: existing.workspaceId ?? null,
    })

    return yield* completeExportLifecycleEffect(input)
  })

  const completeExportLifecycleEffect = Effect.fn("exports.service.completeExportLifecycle")(
    function* (input: Omit<CompleteExportInput, "authorization">) {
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
            return yield* classifyMissingCompleteTransitionEffect(repository, {
              exportArtifactId,
              organizationId,
            })
          }

          yield* recordExportCompletedAuditEffect(auditService, {
            actor: input.actor,
            context: input.context,
            exportArtifact,
          })

          return exportArtifact
        })
      )
    }
  )

  const failExportEffect = Effect.fn("exports.service.failExport")(function* (
    input: FailExportInput
  ) {
    const exportArtifactId = yield* normalizeRequiredTextEffect(
      "exportArtifactId",
      input.exportArtifactId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const repository = yield* dependencies.resolveRepositoryEffect()
    const existing = yield* getExportArtifactRecordEffect(repository, {
      exportArtifactId,
      organizationId,
    })

    yield* requireFailExportAccessEffect({
      authorization: input.authorization,
      exportArtifact: existing,
      organizationId,
      repository,
      workspaceId: existing.workspaceId ?? null,
    })

    return yield* failExportLifecycleEffect(input)
  })

  const failExportLifecycleEffect = Effect.fn("exports.service.failExportLifecycle")(function* (
    input: Omit<FailExportInput, "authorization">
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
          return yield* classifyMissingFailTransitionEffect(repository, {
            exportArtifactId,
            organizationId,
          })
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

  const renderAndStoreExportEffect: ExportsService["renderAndStoreExportEffect"] = Effect.fn(
    "exports.service.renderAndStoreExport"
  )(function* <TInput>(input: RenderAndStoreExportInput<TInput>) {
    const exportArtifact = yield* createExportEffect({
      actor: input.actor,
      authorization: input.authorization,
      context: input.context,
      createdByUserId: input.createdByUserId,
      fileName: input.fileName,
      format: input.renderer.format,
      metadataJson: input.metadataJson,
      organizationId: input.organizationId,
      sourceResource: input.sourceResource,
      title: input.title,
      workspaceId: input.workspaceId,
    })

    const rendered = yield* input.renderer.renderEffect(input.rendererInput).pipe(
      Effect.matchEffect({
        onFailure: (error) =>
          markCreatedExportFailedEffect({
            error,
            exportArtifactId: exportArtifact.id,
            organizationId: exportArtifact.organizationId,
            input,
          }),
        onSuccess: Effect.succeed,
      })
    )

    const storageObject = yield* reserveAndUploadRenderedExportEffect({
      createdByUserId: exportArtifact.createdByUserId,
      fileName: exportArtifact.fileName,
      organizationId: exportArtifact.organizationId,
      rendered,
    }).pipe(
      Effect.matchEffect({
        onFailure: (error) =>
          markCreatedExportFailedEffect({
            error,
            exportArtifactId: exportArtifact.id,
            organizationId: exportArtifact.organizationId,
            input,
          }),
        onSuccess: Effect.succeed,
      })
    )

    return yield* completeExportLifecycleEffect({
      actor: input.actor,
      byteSize: rendered.byteSize,
      checksumSha256: rendered.checksumSha256,
      context: input.context,
      exportArtifactId: exportArtifact.id,
      organizationId: exportArtifact.organizationId,
      storageObjectId: storageObject.id,
    }).pipe(
      Effect.catch((error: ExportsServiceError) =>
        requestUploadedExportStorageCleanupEffect({
          error,
          exportArtifactId: exportArtifact.id,
          organizationId: exportArtifact.organizationId,
          storageObjectId: storageObject.id,
        })
      )
    )
  })

  const getExportEffect = Effect.fn("exports.service.getExport")(function* (input: GetExportInput) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const exportArtifactId = yield* normalizeRequiredTextEffect(
      "exportArtifactId",
      input.exportArtifactId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const actorWorkspaceId = yield* normalizeOptionalTextEffect(
      "authorization.actor.workspaceId",
      input.authorization.actor.workspaceId
    )

    yield* requireGetExportAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      workspaceId: actorWorkspaceId,
    })

    const exportArtifact = yield* getExportArtifactRecordEffect(repository, {
      exportArtifactId,
      organizationId,
    })

    if (
      actorWorkspaceId !== null &&
      actorWorkspaceId.length > 0 &&
      exportArtifact.workspaceId !== actorWorkspaceId
    ) {
      return yield* Effect.fail(new ExportNotFoundError({ exportArtifactId }))
    }

    yield* requireGetExportAccessEffect({
      authorization: input.authorization,
      exportArtifact,
      organizationId,
      repository,
      workspaceId: exportArtifact.workspaceId ?? null,
    })

    return exportArtifact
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
    const actorWorkspaceId = yield* normalizeOptionalTextEffect(
      "authorization.actor.workspaceId",
      input.authorization.actor.workspaceId
    )
    const accessWorkspaceId = workspaceId === undefined ? actorWorkspaceId : workspaceId
    const repositoryWorkspaceId =
      workspaceId === undefined && actorWorkspaceId !== null && actorWorkspaceId.length > 0
        ? actorWorkspaceId
        : workspaceId

    yield* requireListExportsAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      workspaceId: accessWorkspaceId ?? null,
    })

    return yield* repository.listExportArtifactsEffect({
      limit,
      organizationId,
      workspaceId: repositoryWorkspaceId,
    })
  })

  return {
    checkHealthEffect: createCheckHealthEffect(dependencies),
    completeExportEffect,
    createExportEffect,
    failExportEffect,
    getExportEffect,
    listExportsEffect,
    renderAndStoreExportEffect,
  }

  function reserveAndUploadRenderedExportEffect(input: {
    readonly createdByUserId: string | null
    readonly fileName: string
    readonly organizationId: string
    readonly rendered: RenderedExport
  }) {
    const owner = {
      organizationId: input.organizationId,
      type: "organization",
    } as const

    return Effect.gen(function* () {
      const storageObject = yield* dependencies.storageService
        .reserveStorageObjectEffect({
          byteSize: input.rendered.byteSize,
          checksumSha256: input.rendered.checksumSha256,
          contentType: input.rendered.mimeType,
          createdByUserId: input.createdByUserId,
          originalFilename: input.fileName,
          owner,
          purpose: "export",
          visibility: "private",
        })
        .pipe(
          Effect.mapError(
            (cause: unknown) =>
              new ExportStorageError({
                cause,
                operation: "reserveExportStorageObject",
              })
          )
        )

      const result = yield* dependencies.storageService
        .uploadReservedStorageObjectEffect({
          body: input.rendered.body,
          checksumSha256: input.rendered.checksumSha256,
          owner,
          storageObjectId: storageObject.id,
        })
        .pipe(
          Effect.mapError(
            (cause: unknown) =>
              new ExportStorageError({
                cause,
                operation: "uploadExportStorageObject",
                storageObjectId: storageObject.id,
              })
          )
        )

      return result.storageObject
    })
  }

  function markCreatedExportFailedEffect<TInput>(input: {
    readonly error: ExportsServiceError
    readonly exportArtifactId: string
    readonly organizationId: string
    readonly input: RenderAndStoreExportInput<TInput>
  }): Effect.Effect<never, ExportsServiceError> {
    const summary = createExportFailureSummary(input.error)

    return failExportLifecycleEffect({
      actor: input.input.actor,
      context: input.input.context,
      errorCode: summary.errorCode,
      errorMessage: summary.errorMessage,
      exportArtifactId: input.exportArtifactId,
      organizationId: input.organizationId,
    }).pipe(Effect.flatMap(() => Effect.fail(input.error)))
  }

  function requestUploadedExportStorageCleanupEffect(input: {
    readonly error: ExportsServiceError
    readonly exportArtifactId: string
    readonly organizationId: string
    readonly storageObjectId: string
  }): Effect.Effect<never, ExportsServiceError> {
    return Effect.gen(function* () {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const currentExport = yield* repository.getExportArtifactEffect({
        exportArtifactId: input.exportArtifactId,
        organizationId: input.organizationId,
      })

      if (
        currentExport?.status === "completed" &&
        currentExport.storageObjectId === input.storageObjectId
      ) {
        return yield* Effect.fail(input.error)
      }

      const requestedAt = dependencies.now()
      const cleanupRequest = yield* repository.createExportStorageCleanupRequestEffect({
        createdAt: requestedAt,
        exportArtifactId: input.exportArtifactId,
        id: yield* normalizeRequiredTextEffect(
          "storageCleanupRequestId",
          dependencies.createStorageCleanupRequestId()
        ),
        idempotencyKey: createExportStorageCleanupIdempotencyKey({
          exportArtifactId: input.exportArtifactId,
          storageObjectId: input.storageObjectId,
        }),
        organizationId: input.organizationId,
        reason: "completion_failed",
        storageObjectId: input.storageObjectId,
        updatedAt: requestedAt,
      })

      yield* dispatchExportStorageCleanupRequestEffect({
        cleanupRequestId: cleanupRequest.id,
        repository,
      })

      return yield* Effect.fail(input.error)
    })
  }

  function dispatchExportStorageCleanupRequestEffect(input: {
    readonly cleanupRequestId: string
    readonly repository: ExportsRepository
  }): Effect.Effect<void, ExportsServiceError> {
    return Effect.gen(function* () {
      const cleanupRequest = yield* input.repository.getExportStorageCleanupRequestEffect({
        cleanupRequestId: input.cleanupRequestId,
      })

      if (!cleanupRequest || cleanupRequest.status === "completed") {
        return
      }

      yield* dependencies.storageService
        .deleteStorageObjectEffect({
          owner: {
            organizationId: cleanupRequest.organizationId,
            type: "organization",
          },
          storageObjectId: cleanupRequest.storageObjectId,
        })
        .pipe(
          Effect.matchEffect({
            onFailure: (cause: unknown) =>
              markStorageCleanupRequestRetryableEffect(input.repository, {
                cause,
                cleanupRequestId: cleanupRequest.id,
              }),
            onSuccess: () =>
              markStorageCleanupRequestCompletedEffect(input.repository, {
                cleanupRequestId: cleanupRequest.id,
              }),
          })
        )
    })
  }

  function markStorageCleanupRequestCompletedEffect(
    repository: ExportsRepository,
    input: {
      readonly cleanupRequestId: string
    }
  ): Effect.Effect<void, ExportsServiceError> {
    const completedAt = dependencies.now()

    return repository
      .markExportStorageCleanupRequestCompletedEffect({
        cleanupRequestId: input.cleanupRequestId,
        completedAt,
      })
      .pipe(Effect.asVoid)
  }

  function markStorageCleanupRequestRetryableEffect(
    repository: ExportsRepository,
    input: {
      readonly cause: unknown
      readonly cleanupRequestId: string
    }
  ): Effect.Effect<void, ExportsServiceError> {
    const now = dependencies.now()

    return repository
      .markExportStorageCleanupRequestRetryableEffect({
        cleanupRequestId: input.cleanupRequestId,
        errorMessage: truncateExportFailureMessage(getUnknownErrorMessage(input.cause)),
        nextAttemptAt: new Date(now.getTime() + 60_000),
      })
      .pipe(Effect.asVoid)
  }
}

function createExportStorageCleanupIdempotencyKey(input: {
  readonly exportArtifactId: string
  readonly storageObjectId: string
}): string {
  return `export.storage.cleanup:completion_failed:${input.exportArtifactId}:${input.storageObjectId}`
}

function createExportFailureSummary(error: ExportsServiceError): {
  readonly errorCode: string
  readonly errorMessage: string
} {
  return {
    errorCode: error._tag,
    errorMessage: truncateExportFailureMessage(error.message),
  }
}

function truncateExportFailureMessage(message: string): string {
  const normalized = message.trim()

  return normalized.length > 500 ? normalized.slice(0, 497) + "..." : normalized
}

function getUnknownErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const classifyMissingCompleteTransitionEffect = Effect.fn(
  "exports.service.classifyMissingCompleteTransition"
)(function* (
  repository: Pick<ExportsRepository, "getExportArtifactEffect">,
  input: {
    readonly exportArtifactId: string
    readonly organizationId: string
  }
) {
  const current = yield* getExportArtifactRecordEffect(repository, input)

  yield* requireExportArtifactStatusEffect(current, {
    expected: "pending",
    transition: "complete",
  })

  return yield* Effect.fail(
    new ExportInputError({
      field: "storageObjectId",
      message:
        "Exports storageObjectId must reference an available export storage object owned by the export organization with matching byte size and checksum.",
    })
  )
})

const classifyMissingFailTransitionEffect = Effect.fn(
  "exports.service.classifyMissingFailTransition"
)(function* (
  repository: Pick<ExportsRepository, "getExportArtifactEffect">,
  input: {
    readonly exportArtifactId: string
    readonly organizationId: string
  }
) {
  const current = yield* getExportArtifactRecordEffect(repository, input)

  yield* requireExportArtifactStatusEffect(current, {
    expected: "pending",
    transition: "fail",
  })

  return yield* Effect.fail(new ExportNotFoundError({ exportArtifactId: input.exportArtifactId }))
})

const requireWorkspaceOwnedByOrganizationEffect = Effect.fn(
  "exports.service.requireWorkspaceOwnedByOrganization"
)(function* (
  repository: Pick<ExportsRepository, "exportWorkspaceBelongsToOrganizationEffect">,
  input: {
    readonly organizationId: string
    readonly workspaceId: string | null
  }
) {
  if (input.workspaceId === null || input.workspaceId.length === 0) {
    return
  }

  const belongsToOrganization = yield* repository.exportWorkspaceBelongsToOrganizationEffect({
    organizationId: input.organizationId,
    workspaceId: input.workspaceId,
  })

  if (belongsToOrganization) {
    return
  }

  return yield* Effect.fail(
    new ExportInputError({
      field: "workspaceId",
      message: "Exports workspaceId must reference a workspace owned by the export organization.",
    })
  )
})
