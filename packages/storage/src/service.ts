import { createHash } from "node:crypto"

import { Effect } from "effect"

import {
  StorageObjectInputError,
  StorageObjectNotFoundError,
  StorageObjectRepositoryError,
  StorageProviderConfigurationError,
  StorageProviderResolutionError,
  type StorageObjectError,
  type StorageProviderError,
} from "./errors.js"
import type {
  StorageLifecycleProviderService,
  StorageProviderAccess,
  StorageProviderBody,
  StorageProviderUploadResult,
} from "./providers/types.js"
import {
  createStorageObjectKey,
  normalizeStorageObjectOwner,
  STORAGE_OBJECT_PROVIDERS,
  type StorageObjectOwner,
  type StorageObjectProvider,
  type StorageObjectPurpose,
  type StorageObjectVisibility,
} from "./objects.js"
import { assertStorageProviderObjectKeyEffect } from "./providers/object-key.js"
import type { StorageObjectRecord, StorageObjectRepository } from "./repository.js"
import { createDefaultStorageObjectRepositoryEffect } from "./repository.js"

export type StorageServiceEffect<T, ProviderError = StorageProviderError> = Effect.Effect<
  T,
  ProviderError | StorageProviderError | StorageObjectError
>

const STORAGE_UPLOAD_OPERATION_TIMEOUT_MS = 14 * 60 * 1000
export const STORAGE_UPLOAD_SETTLEMENT_LEASE_MS = 15 * 60 * 1000

export type ReserveStorageObjectInput = {
  readonly bucket?: string
  readonly byteSize: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly createdByUserId?: string | null
  readonly objectKey?: string
  readonly originalFilename?: string | null
  readonly owner: StorageObjectOwner
  readonly provider?: StorageObjectProvider
  readonly purpose: StorageObjectPurpose
  readonly visibility?: StorageObjectVisibility
}

export type UploadReservedStorageObjectInput = {
  readonly abortSignal?: AbortSignal
  readonly access?: StorageProviderAccess
  readonly body: StorageProviderBody
  readonly cacheControlMaxAge?: number
  readonly checksumSha256?: string | null
  readonly multipart?: boolean
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
  readonly token?: string
}

export type UploadReservedStorageObjectResult = {
  readonly storageObject: StorageObjectRecord
  readonly upload: StorageProviderUploadResult
}

export type RepairStorageObjectResult = {
  readonly disposition:
    | "abandoned_unattempted_reservation"
    | "already_deleted"
    | "deleted_possible_bytes"
    | "repair_pending_upload_settlement"
  readonly providerDeleteAttempted: boolean
  readonly storageObject: StorageObjectRecord
}

export type ReadStorageObjectTextInput = {
  readonly abortSignal?: AbortSignal
  readonly access?: StorageProviderAccess
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
  readonly token?: string
  readonly useCache?: boolean
}

export type ReadStorageObjectTextResult = {
  readonly contentText: string
  readonly storageObject: StorageObjectRecord
}

export type StorageService<ProviderError = StorageProviderError> = {
  readonly deleteStorageObjectEffect: (input: {
    readonly abortSignal?: AbortSignal
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
    readonly token?: string
  }) => StorageServiceEffect<StorageObjectRecord, ProviderError>
  readonly getStorageObjectEffect: (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord, ProviderError>
  readonly listStorageObjectsEffect: (input: {
    readonly owner: StorageObjectOwner
  }) => StorageServiceEffect<StorageObjectRecord[], ProviderError>
  readonly markStorageObjectAvailableEffect: (input: {
    readonly checksumSha256?: string | null
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord, ProviderError>
  readonly markStorageObjectDeletedEffect: (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord, ProviderError>
  readonly markStorageObjectFailedEffect: (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord, ProviderError>
  readonly readStorageObjectTextEffect: (
    input: ReadStorageObjectTextInput
  ) => StorageServiceEffect<ReadStorageObjectTextResult, ProviderError>
  readonly reserveStorageObjectEffect: (
    input: ReserveStorageObjectInput
  ) => StorageServiceEffect<StorageObjectRecord, ProviderError>
  readonly uploadReservedStorageObjectEffect: (
    input: UploadReservedStorageObjectInput
  ) => StorageServiceEffect<UploadReservedStorageObjectResult, ProviderError>
}

export type StorageRepairService<ProviderError = StorageProviderError> =
  StorageService<ProviderError> & {
    readonly repairStorageObjectEffect: (input: {
      readonly abortSignal?: AbortSignal
      readonly owner: StorageObjectOwner
      readonly storageObjectId: string
      readonly token?: string
    }) => StorageServiceEffect<RepairStorageObjectResult, ProviderError>
  }

export type CreateStorageServiceOptions<ProviderError = StorageProviderError> = {
  readonly createId?: () => string
  readonly getBlobService?: (
    provider: StorageObjectProvider
  ) =>
    | Promise<StorageLifecycleProviderService<ProviderError>>
    | StorageLifecycleProviderService<ProviderError>
  readonly getRepository?: () => Promise<StorageObjectRepository> | StorageObjectRepository
  readonly now?: () => Date
}

export function createStorageService<ProviderError = StorageProviderError>(
  options: CreateStorageServiceOptions<ProviderError> = {}
): StorageRepairService<ProviderError> {
  type ResolvedProviderError = ProviderError | StorageProviderError

  const createId = options.createId ?? createStorageObjectId
  const getBlobService = options.getBlobService
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const resolveStorageObjectProviderEffect = Effect.fn("storage.service.resolveObjectProvider")(
    function* (storageObject: StorageObjectRecord, operation: string) {
      const provider = STORAGE_OBJECT_PROVIDERS.find(
        (candidate) => candidate === storageObject.provider
      )

      if (!provider || (!getBlobService && provider !== "vercel_blob")) {
        return yield* Effect.fail(
          new StorageObjectInputError({
            field: "provider",
            message: `Storage object ${storageObject.id} uses provider ${storageObject.provider}; ${operation} requires an explicitly injected provider service.`,
          })
        )
      }

      return provider
    }
  )
  const resolveBlobServiceEffect = Effect.fn("storage.service.resolveBlobService")(function* (
    provider: StorageObjectProvider
  ) {
    if (!getBlobService) {
      return yield* Effect.tryPromise({
        try: async () => {
          const { createStorageBlobService } = await import("./providers/vercel/index.js")

          return widenStorageLifecycleProviderServiceError<StorageProviderError, ProviderError>(
            createStorageBlobService()
          )
        },
        catch: (cause) =>
          new StorageProviderConfigurationError({
            cause,
          }),
      })
    }

    const providerService = yield* Effect.tryPromise({
      try: () => Promise.resolve(getBlobService(provider)),
      catch: (cause) =>
        new StorageProviderResolutionError({
          cause,
        }),
    })

    return widenStorageLifecycleProviderServiceError<ProviderError, StorageProviderError>(
      providerService
    )
  })
  const resolveRepositoryEffect = Effect.fn("storage.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultStorageObjectRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "resolveStorageObjectRepository",
        }),
    })
  })
  const reserveStorageObjectEffect = Effect.fn("storage.service.reserve")(function* (
    input: ReserveStorageObjectInput
  ) {
    yield* assertStorageObjectContentEffect(input)

    const repository = yield* resolveRepositoryEffect()
    const id = createId()
    const owner = normalizeStorageObjectOwner(input.owner)
    const objectKey =
      input.objectKey ??
      createStorageObjectKey({
        id,
        originalFilename: input.originalFilename,
        owner: input.owner,
        purpose: input.purpose,
      })

    yield* assertStorageProviderObjectKeyEffect(objectKey)

    return yield* repository.createStorageObjectEffect({
      bucket: input.bucket,
      byteSize: input.byteSize,
      checksumSha256: input.checksumSha256,
      contentType: input.contentType,
      createdByUserId: input.createdByUserId,
      id,
      objectKey,
      organizationId: owner.organizationId,
      originalFilename: input.originalFilename,
      ownerId: owner.ownerId,
      ownerType: owner.ownerType,
      provider: input.provider,
      purpose: input.purpose,
      status: "pending",
      visibility: input.visibility,
    })
  })
  const getStorageObjectEffect = Effect.fn("storage.service.get")(function* (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) {
    const repository = yield* resolveRepositoryEffect()
    const record = yield* repository.findStorageObjectByIdEffect(createStorageObjectScope(input))

    if (!record) {
      return yield* Effect.fail(
        new StorageObjectNotFoundError({
          storageObjectId: input.storageObjectId,
        })
      )
    }

    return record
  })
  const listStorageObjectsEffect = Effect.fn("storage.service.list")(function* (input: {
    readonly owner: StorageObjectOwner
  }) {
    const repository = yield* resolveRepositoryEffect()
    const owner = normalizeStorageObjectOwner(input.owner)

    return yield* repository.listStorageObjectsEffect({
      organizationId: owner.organizationId,
      ownerId: owner.ownerId,
      ownerType: owner.ownerType,
    })
  })
  const markStorageObjectAvailableEffect = Effect.fn("storage.service.markAvailable")(
    function* (input: {
      readonly checksumSha256?: string | null
      readonly owner: StorageObjectOwner
      readonly storageObjectId: string
    }) {
      const repository = yield* resolveRepositoryEffect()
      const existingRecord = yield* getStorageObjectEffect(input)

      yield* assertStorageObjectTransitionEffect({
        nextStatus: "available",
        storageObject: existingRecord,
      })

      const record = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        availableAt: now(),
        checksumSha256: input.checksumSha256,
        deletedAt: null,
        expectedStatus: existingRecord.status,
        status: "available",
      })

      const availableRecord = yield* assertStorageObjectStatusUpdateEffect(repository, {
        nextStatus: "available",
        record,
        scope: createStorageObjectScope(input),
      })

      return availableRecord
    }
  )
  const markStorageObjectFailedEffect = Effect.fn("storage.service.markFailed")(function* (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) {
    const repository = yield* resolveRepositoryEffect()
    const existingRecord = yield* getStorageObjectEffect(input)

    if (existingRecord.status === "failed") {
      return existingRecord
    }

    yield* assertStorageObjectTransitionEffect({
      nextStatus: "failed",
      storageObject: existingRecord,
    })

    const record = yield* repository.updateStorageObjectStatusEffect({
      ...createStorageObjectScope(input),
      availableAt: null,
      deletedAt: null,
      expectedStatus: existingRecord.status,
      status: "failed",
    })

    const failedRecord = yield* assertStorageObjectStatusUpdateEffect(repository, {
      nextStatus: "failed",
      record,
      scope: createStorageObjectScope(input),
    })

    return failedRecord
  })
  const markStorageObjectDeletedEffect = Effect.fn("storage.service.markDeleted")(
    function* (input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string }) {
      const repository = yield* resolveRepositoryEffect()
      const existingRecord = yield* getStorageObjectEffect(input)

      if (existingRecord.status === "deleted") {
        return existingRecord
      }

      yield* assertStorageObjectTransitionEffect({
        nextStatus: "deleted",
        storageObject: existingRecord,
      })

      const record = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        availableAt: null,
        deletedAt: now(),
        expectedStatus: existingRecord.status,
        status: "deleted",
      })

      const deletedRecord = yield* assertStorageObjectStatusUpdateEffect(repository, {
        allowAlreadyDeleted: true,
        nextStatus: "deleted",
        record,
        scope: createStorageObjectScope(input),
      })

      return deletedRecord
    }
  )
  const markStorageObjectUploadAttemptedEffect = Effect.fn("storage.service.markUploadAttempted")(
    function* (input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string }) {
      const repository = yield* resolveRepositoryEffect()
      const existingRecord = yield* getStorageObjectEffect(input)

      if (existingRecord.status !== "pending") {
        return yield* Effect.fail(
          new StorageObjectInputError({
            field: "status",
            message: `Cannot upload storage object ${existingRecord.id} from ${existingRecord.status} state.`,
          })
        )
      }

      if (existingRecord.uploadAttemptedAt !== null) {
        return yield* Effect.fail(
          new StorageObjectInputError({
            field: "uploadAttemptedAt",
            message: `Storage object ${existingRecord.id} already has a possible provider upload and must be repaired before another upload.`,
          })
        )
      }

      const record = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        expectedStatus: "pending",
        expectedUploadAttemptedAt: null,
        status: "pending",
        uploadAttemptedAt: now(),
      })

      if (record) {
        return record
      }

      const currentRecord = yield* getStorageObjectEffect(input)

      return yield* Effect.fail(
        new StorageObjectInputError({
          field: currentRecord.uploadAttemptedAt === null ? "status" : "uploadAttemptedAt",
          message: `Storage object ${currentRecord.id} changed before its upload attempt could be recorded.`,
        })
      )
    }
  )
  const markStorageObjectUploadSettledEffect = Effect.fn("storage.service.markUploadSettled")(
    function* (input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string }) {
      const repository = yield* resolveRepositoryEffect()
      const existingRecord = yield* getStorageObjectEffect(input)

      if (existingRecord.uploadSettledAt !== null) {
        return existingRecord
      }

      const settledAt = now()
      const record = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        expectedStatus: existingRecord.status,
        expectedUploadSettledAt: null,
        status: existingRecord.status,
        uploadSettledAt: settledAt,
      })

      if (record) {
        return record
      }

      const currentRecord = yield* getStorageObjectEffect(input)

      if (currentRecord.uploadSettledAt !== null) {
        return currentRecord
      }

      const retriedRecord = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        expectedStatus: currentRecord.status,
        expectedUploadSettledAt: null,
        status: currentRecord.status,
        uploadSettledAt: settledAt,
      })

      if (retriedRecord) {
        return retriedRecord
      }

      const finalRecord = yield* getStorageObjectEffect(input)

      if (finalRecord.uploadSettledAt !== null) {
        return finalRecord
      }

      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "status",
          message: `Storage object ${finalRecord.id} changed before its provider upload settlement could be recorded.`,
        })
      )
    }
  )
  const settleSuccessfulStorageObjectUploadEffect = Effect.fn(
    "storage.service.settleSuccessfulUpload"
  )(function* (input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string }) {
    return yield* markStorageObjectUploadSettledEffect(input).pipe(
      Effect.catchTag("StorageObjectRepositoryError", (error) =>
        markStorageObjectUploadSettledEffect(input).pipe(
          Effect.catchTag("StorageObjectRepositoryError", () => Effect.void),
          Effect.andThen(markStorageObjectFailedEffect(input)),
          Effect.andThen(Effect.fail(error))
        )
      )
    )
  })
  const settleFailedStorageObjectUploadEffect = Effect.fn("storage.service.settleFailedUpload")(
    function* (
      input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string },
      error: ResolvedProviderError
    ) {
      yield* markStorageObjectUploadSettledEffect(input).pipe(
        Effect.catchTag("StorageObjectRepositoryError", () =>
          markStorageObjectUploadSettledEffect(input).pipe(
            Effect.catchTag("StorageObjectRepositoryError", () => Effect.void)
          )
        )
      )
      yield* markStorageObjectFailedEffect(input)

      return yield* Effect.fail(error)
    }
  )
  const uploadReservedStorageObjectEffect = Effect.fn("storage.service.uploadReserved")(function* (
    input: UploadReservedStorageObjectInput
  ) {
    const storageObject = yield* getStorageObjectEffect(input)

    const provider = yield* resolveStorageObjectProviderEffect(
      storageObject,
      "uploadReservedStorageObject"
    )
    yield* assertStorageObjectTransitionEffect({
      nextStatus: "available",
      storageObject,
    })
    const bodySnapshot = yield* createStorageBlobBodySnapshotEffect(input.body)
    const checksumSha256 = yield* verifyUploadBodyMatchesMetadataEffect({
      actual: bodySnapshot,
      expectedByteSize: storageObject.byteSize,
      expectedChecksumSha256: input.checksumSha256 ?? storageObject.checksumSha256,
    })
    const blobService = yield* resolveBlobServiceEffect(provider)
    const attemptedStorageObject = yield* markStorageObjectUploadAttemptedEffect(input)
    const uploadAbortSignal = createUploadSettlementAbortSignal({
      abortSignal: input.abortSignal,
    })

    const upload = yield* blobService
      .uploadStorageObjectEffect({
        abortSignal: uploadAbortSignal,
        access: input.access,
        body: input.body,
        cacheControlMaxAge: input.cacheControlMaxAge,
        contentType: attemptedStorageObject.contentType,
        maximumSizeInBytes: attemptedStorageObject.byteSize,
        multipart: input.multipart,
        objectKey: attemptedStorageObject.objectKey,
        token: input.token,
      })
      .pipe(
        Effect.matchEffect({
          onFailure: (error) => settleFailedStorageObjectUploadEffect(input, error),
          onSuccess: (result) =>
            settleSuccessfulStorageObjectUploadEffect(input).pipe(Effect.as(result)),
        })
      )

    const availableObject = yield* markStorageObjectAvailableEffect({
      checksumSha256,
      owner: input.owner,
      storageObjectId: input.storageObjectId,
    }).pipe(
      Effect.catchTags({
        StorageObjectInputError: (error) =>
          Effect.gen(function* () {
            yield* blobService.deleteStorageObjectEffect({
              abortSignal: input.abortSignal,
              objectKey: attemptedStorageObject.objectKey,
              token: input.token,
            })
            yield* markStorageObjectDeletedEffect(input)

            return yield* Effect.fail(error)
          }),
        StorageObjectNotFoundError: (error) =>
          Effect.gen(function* () {
            yield* blobService.deleteStorageObjectEffect({
              abortSignal: input.abortSignal,
              objectKey: attemptedStorageObject.objectKey,
              token: input.token,
            })

            return yield* Effect.fail(error)
          }),
      })
    )

    return {
      storageObject: availableObject,
      upload,
    } satisfies UploadReservedStorageObjectResult
  })
  const readStorageObjectTextEffect = Effect.fn("storage.service.readText")(function* (
    input: ReadStorageObjectTextInput
  ) {
    const storageObject = yield* getStorageObjectEffect(input)

    const provider = yield* resolveStorageObjectProviderEffect(
      storageObject,
      "readStorageObjectText"
    )

    if (storageObject.status !== "available") {
      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "status",
          message: `Storage object ${storageObject.id} must be available before reading bytes.`,
        })
      )
    }

    const blobService = yield* resolveBlobServiceEffect(provider)
    const result = yield* blobService.readStorageObjectTextEffect({
      abortSignal: input.abortSignal,
      access: input.access,
      objectKey: storageObject.objectKey,
      token: input.token,
      useCache: input.useCache,
    })

    return {
      contentText: result.contentText,
      storageObject,
    } satisfies ReadStorageObjectTextResult
  })
  const deleteStorageObjectWithEvidenceEffect = Effect.fn("storage.service.deleteWithEvidence")(
    function* (input: {
      readonly abortSignal?: AbortSignal
      readonly owner: StorageObjectOwner
      readonly storageObjectId: string
      readonly token?: string
    }) {
      let storageObject = yield* getStorageObjectEffect(input)
      let claimedUnsettledUpload = false

      const provider = yield* resolveStorageObjectProviderEffect(
        storageObject,
        "deleteStorageObject"
      )

      if (storageObject.status === "deleted") {
        return {
          disposition: "already_deleted",
          providerDeleteAttempted: false,
          storageObject,
        } satisfies RepairStorageObjectResult
      }

      if (storageObject.status === "pending" && storageObject.uploadAttemptedAt === null) {
        const repository = yield* resolveRepositoryEffect()
        const pendingDeletedRecord = yield* repository.updateStorageObjectStatusEffect({
          ...createStorageObjectScope(input),
          availableAt: null,
          deletedAt: now(),
          expectedStatus: "pending",
          expectedUploadAttemptedAt: null,
          status: "deleted",
        })

        if (pendingDeletedRecord) {
          return {
            disposition: "abandoned_unattempted_reservation",
            providerDeleteAttempted: false,
            storageObject: pendingDeletedRecord,
          } satisfies RepairStorageObjectResult
        }

        storageObject = yield* getStorageObjectEffect(input)

        if (storageObject.status === "deleted") {
          return {
            disposition: "already_deleted",
            providerDeleteAttempted: false,
            storageObject,
          } satisfies RepairStorageObjectResult
        }
      }

      if (storageObject.status === "pending") {
        const repository = yield* resolveRepositoryEffect()
        const claimedRepairRecord = yield* repository.updateStorageObjectStatusEffect({
          ...createStorageObjectScope(input),
          availableAt: null,
          deletedAt: null,
          expectedStatus: "pending",
          status: "failed",
        })

        claimedUnsettledUpload =
          claimedRepairRecord !== null &&
          isUploadSettlementLeaseActive({
            now: now(),
            storageObject: claimedRepairRecord,
          })
        storageObject = claimedRepairRecord ?? (yield* getStorageObjectEffect(input))

        if (storageObject.status === "deleted") {
          return {
            disposition: "already_deleted",
            providerDeleteAttempted: false,
            storageObject,
          } satisfies RepairStorageObjectResult
        }

        if (storageObject.status === "pending") {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "status",
              message: `Cannot claim storage object ${storageObject.id} for repair from pending state.`,
            })
          )
        }
      }

      if (
        !claimedUnsettledUpload &&
        storageObject.status === "failed" &&
        storageObject.uploadAttemptedAt !== null &&
        storageObject.uploadSettledAt === null &&
        isUploadSettlementLeaseActive({
          now: now(),
          storageObject,
        })
      ) {
        return {
          disposition: "repair_pending_upload_settlement",
          providerDeleteAttempted: false,
          storageObject,
        } satisfies RepairStorageObjectResult
      }

      const blobService = yield* resolveBlobServiceEffect(provider)

      yield* blobService.deleteStorageObjectEffect({
        abortSignal: input.abortSignal,
        objectKey: storageObject.objectKey,
        token: input.token,
      })

      if (claimedUnsettledUpload) {
        return {
          disposition: "repair_pending_upload_settlement",
          providerDeleteAttempted: true,
          storageObject,
        } satisfies RepairStorageObjectResult
      }

      const deletedStorageObject = yield* markStorageObjectDeletedEffect(input)

      return {
        disposition: "deleted_possible_bytes",
        providerDeleteAttempted: true,
        storageObject: deletedStorageObject,
      } satisfies RepairStorageObjectResult
    }
  )
  const deleteStorageObjectEffect = Effect.fn("storage.service.delete")(function* (input: {
    readonly abortSignal?: AbortSignal
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
    readonly token?: string
  }) {
    const result = yield* deleteStorageObjectWithEvidenceEffect(input)

    return result.storageObject
  })
  const repairStorageObjectEffect = Effect.fn("storage.service.repair")(function* (input: {
    readonly abortSignal?: AbortSignal
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
    readonly token?: string
  }) {
    return yield* deleteStorageObjectWithEvidenceEffect(input)
  })

  return {
    deleteStorageObjectEffect,
    getStorageObjectEffect,
    listStorageObjectsEffect,
    markStorageObjectAvailableEffect,
    markStorageObjectDeletedEffect,
    markStorageObjectFailedEffect,
    readStorageObjectTextEffect,
    repairStorageObjectEffect,
    reserveStorageObjectEffect,
    uploadReservedStorageObjectEffect,
  }
}

function widenStorageLifecycleProviderServiceError<ProviderError, AdditionalError>(
  service: StorageLifecycleProviderService<ProviderError>
): StorageLifecycleProviderService<ProviderError | AdditionalError> {
  return service
}

export function createStorageObjectId(): string {
  return `obj_${crypto.randomUUID()}`
}

function createUploadSettlementAbortSignal(input: {
  readonly abortSignal?: AbortSignal
}): AbortSignal {
  const operationTimeout = AbortSignal.timeout(STORAGE_UPLOAD_OPERATION_TIMEOUT_MS)

  return input.abortSignal
    ? AbortSignal.any([input.abortSignal, operationTimeout])
    : operationTimeout
}

function isUploadSettlementLeaseActive(input: {
  readonly now: Date
  readonly storageObject: StorageObjectRecord
}): boolean {
  const { uploadAttemptedAt, uploadSettledAt } = input.storageObject

  if (uploadAttemptedAt === null || uploadSettledAt !== null) {
    return false
  }

  return input.now.getTime() <= uploadAttemptedAt.getTime() + STORAGE_UPLOAD_SETTLEMENT_LEASE_MS
}

const assertStorageObjectContentEffect = Effect.fn("storage.service.assertContent")(function* (
  input: ReserveStorageObjectInput
) {
  if (!input.contentType.trim()) {
    return yield* Effect.fail(
      new StorageObjectInputError({
        field: "contentType",
        message: "Storage objects require a non-empty content type.",
      })
    )
  }

  if (!Number.isSafeInteger(input.byteSize) || input.byteSize < 0) {
    return yield* Effect.fail(
      new StorageObjectInputError({
        field: "byteSize",
        message: "Storage objects require a non-negative safe integer byte size.",
      })
    )
  }
})

const allowedStorageObjectStatusTransitions = {
  available: ["pending"],
  deleted: ["available", "failed", "pending", "quarantined"],
  failed: ["pending"],
} satisfies Record<"available" | "deleted" | "failed", readonly StorageObjectRecord["status"][]>

const assertStorageObjectTransitionEffect = Effect.fn("storage.service.assertTransition")(
  function* (input: {
    readonly nextStatus: keyof typeof allowedStorageObjectStatusTransitions
    readonly storageObject: StorageObjectRecord
  }) {
    if (
      !allowedStorageObjectStatusTransitions[input.nextStatus].some(
        (status) => status === input.storageObject.status
      )
    ) {
      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "status",
          message: `Cannot mark storage object ${input.storageObject.id} ${input.nextStatus} from ${input.storageObject.status}.`,
        })
      )
    }
  }
)

const assertStorageObjectStatusUpdateEffect = Effect.fn("storage.service.assertStatusUpdate")(
  function* (
    repository: StorageObjectRepository,
    input: {
      readonly allowAlreadyDeleted?: boolean
      readonly nextStatus: keyof typeof allowedStorageObjectStatusTransitions
      readonly record: StorageObjectRecord | null
      readonly scope: ReturnType<typeof createStorageObjectScope>
    }
  ) {
    if (input.record) {
      return input.record
    }

    const current = yield* repository.findStorageObjectByIdEffect(input.scope)

    if (!current) {
      return yield* Effect.fail(
        new StorageObjectNotFoundError({
          storageObjectId: input.scope.storageObjectId,
        })
      )
    }

    if ((input.allowAlreadyDeleted ?? false) && current.status === "deleted") {
      return current
    }

    return yield* Effect.fail(
      new StorageObjectInputError({
        field: "status",
        message: `Cannot mark storage object ${current.id} ${input.nextStatus} from ${current.status}.`,
      })
    )
  }
)

type StorageBlobBodySnapshot = {
  readonly byteSize: number
  readonly checksumSha256: string
}

const createStorageBlobBodySnapshotEffect = Effect.fn("storage.service.snapshotUploadBody")(
  function* (body: StorageProviderBody) {
    if (typeof body === "string") {
      return createStorageBlobBodySnapshot(new TextEncoder().encode(body))
    }

    if (body instanceof Uint8Array) {
      return createStorageBlobBodySnapshot(body)
    }

    if (body instanceof ArrayBuffer) {
      return createStorageBlobBodySnapshot(new Uint8Array(body))
    }

    if (ArrayBuffer.isView(body)) {
      return createStorageBlobBodySnapshot(
        new Uint8Array(body.buffer, body.byteOffset, body.byteLength)
      )
    }

    if (body instanceof Blob) {
      const arrayBuffer = yield* Effect.tryPromise({
        try: () => body.arrayBuffer(),
        catch: (cause) =>
          new StorageObjectInputError({
            field: "body",
            message: `Storage upload body could not be inspected before upload: ${String(cause)}`,
          }),
      })

      return createStorageBlobBodySnapshot(new Uint8Array(arrayBuffer))
    }

    return yield* Effect.fail(
      new StorageObjectInputError({
        field: "body",
        message:
          "Storage uploads require a body with a known byte size and checksum before metadata can be marked available.",
      })
    )
  }
)

const verifyUploadBodyMatchesMetadataEffect = Effect.fn("storage.service.verifyUploadBodyMetadata")(
  function* (input: {
    readonly actual: StorageBlobBodySnapshot
    readonly expectedByteSize: number
    readonly expectedChecksumSha256?: string | null
  }) {
    if (input.actual.byteSize !== input.expectedByteSize) {
      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "byteSize",
          message: `Storage upload body byte size ${input.actual.byteSize} does not match reserved size ${input.expectedByteSize}.`,
        })
      )
    }

    const normalizedExpectedChecksumSha256 = input.expectedChecksumSha256?.trim() ?? ""
    const expectedChecksumSha256 =
      normalizedExpectedChecksumSha256.length > 0 ? normalizedExpectedChecksumSha256 : null

    if (
      expectedChecksumSha256 !== null &&
      expectedChecksumSha256.length > 0 &&
      expectedChecksumSha256.toLowerCase() !== input.actual.checksumSha256
    ) {
      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "checksumSha256",
          message: "Storage upload body checksum does not match reserved checksum metadata.",
        })
      )
    }

    return input.actual.checksumSha256
  }
)

function createStorageBlobBodySnapshot(bytes: Uint8Array): StorageBlobBodySnapshot {
  return {
    byteSize: bytes.byteLength,
    checksumSha256: createHash("sha256").update(bytes).digest("hex"),
  }
}

function createStorageObjectScope(input: {
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
}) {
  const owner = normalizeStorageObjectOwner(input.owner)

  return {
    organizationId: owner.organizationId,
    ownerId: owner.ownerId,
    ownerType: owner.ownerType,
    storageObjectId: input.storageObjectId,
  }
}
