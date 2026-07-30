import { createHash } from "node:crypto"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  StorageBlobKeyError,
  StorageBlobProviderError,
  StorageBlobNotFoundError,
  StorageObjectInputError,
  StorageObjectNotFoundError,
  StorageObjectRepositoryError,
  StorageProviderResolutionError,
} from "./errors.js"
import type { StorageProviderTextResult, StorageProviderUploadResult } from "./blob.js"
import type {
  CreateStorageObjectRecordInput,
  StorageObjectRecord,
  StorageObjectRepository,
  UpdateStorageObjectStatusInput,
} from "./repository.js"
import type {
  DeleteStorageProviderObjectInput,
  ReadStorageProviderObjectTextInput,
  StorageLifecycleProviderService,
  StorageProviderBody,
  UploadStorageProviderObjectInput,
} from "./providers/types.js"
import { createStorageService, STORAGE_UPLOAD_SETTLEMENT_LEASE_MS } from "./service.js"

describe("createStorageService", () => {
  it.effect("reserves pending storage object metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getRepository: () => repository,
      })

      const record = yield* service.reserveStorageObjectEffect({
        byteSize: 2048,
        contentType: "application/pdf",
        createdByUserId: "user_1",
        originalFilename: "policy.pdf",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
        visibility: "organization",
      })

      assert.deepStrictEqual(record, {
        availableAt: null,
        bucket: "default",
        byteSize: 2048,
        checksumSha256: null,
        contentType: "application/pdf",
        createdAt: stableDate,
        createdByUserId: "user_1",
        deletedAt: null,
        id: "obj_1",
        objectKey: "orgs/org_1/documents/obj_1/policy.pdf",
        organizationId: "org_1",
        originalFilename: "policy.pdf",
        ownerId: "org_1",
        ownerType: "organization",
        provider: "vercel_blob",
        purpose: "document",
        status: "pending",
        uploadAttemptedAt: null,
        uploadSettledAt: null,
        updatedAt: stableDate,
        visibility: "organization",
      })
    })
  )

  it.effect("uploads bytes to a reserved deterministic object key and marks it available", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const abortController = new AbortController()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const result = yield* service.uploadReservedStorageObjectEffect({
        abortSignal: abortController.signal,
        body: "hello",
        checksumSha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const uploadCall = getOnlyUploadCall(blobService.uploadCalls)

      assert.strictEqual(uploadCall.objectKey, "orgs/org_1/documents/obj_1/notes.txt")
      assert.ok(uploadCall.abortSignal)
      assert.notStrictEqual(uploadCall.abortSignal, abortController.signal)
      abortController.abort()
      assert.isTrue(uploadCall.abortSignal.aborted)
      assert.strictEqual(uploadCall.body, "hello")
      assert.strictEqual(uploadCall.contentType, "text/plain")
      assert.strictEqual(uploadCall.maximumSizeInBytes, 5)
      assert.strictEqual(result.upload.pathname, "orgs/org_1/documents/obj_1/notes.txt")
      assert.strictEqual(result.storageObject.status, "available")
      assert.strictEqual(
        result.storageObject.checksumSha256,
        "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
      )
      assert.deepStrictEqual(result.storageObject.availableAt, stableDate)
    })
  )

  it.effect("accepts a provider-neutral lifecycle service without Vercel alias methods", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const storedText = new Map<string, string>()
      const requestedProviders: string[] = []
      const provider: StorageLifecycleProviderService = {
        deleteStorageObjectEffect: (input) =>
          Effect.sync(() => {
            storedText.delete(input.objectKey)
          }),
        readStorageObjectTextEffect: (input) =>
          Effect.gen(function* () {
            const contentText = storedText.get(input.objectKey)

            if (contentText === undefined) {
              return yield* Effect.fail(
                new StorageBlobNotFoundError({
                  objectKey: input.objectKey,
                })
              )
            }

            return createStorageTextResult(input.objectKey, contentText)
          }),
        uploadStorageObjectEffect: (input) =>
          Effect.sync(() => {
            assert.strictEqual(input.token, "generic-provider-token")

            if (typeof input.body !== "string") {
              throw new TypeError("Expected the focused provider contract test body to be text.")
            }

            storedText.set(input.objectKey, input.body)

            return createStorageUploadResult(input.objectKey, input.contentType)
          }),
      }
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: (storageObjectProvider) => {
          requestedProviders.push(storageObjectProvider)
          return provider
        },
        getRepository: () => repository,
        now: () => stableDate,
      })
      const owner = {
        organizationId: "org_1",
        type: "organization" as const,
      }

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner,
        provider: "local_fake",
        purpose: "document",
      })
      yield* service.uploadReservedStorageObjectEffect({
        body: "hello",
        owner,
        storageObjectId: "obj_1",
        token: "generic-provider-token",
      })
      const read = yield* service.readStorageObjectTextEffect({
        owner,
        storageObjectId: "obj_1",
        token: "generic-provider-token",
      })
      const deleted = yield* service.deleteStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
        token: "generic-provider-token",
      })

      assert.strictEqual(read.contentText, "hello")
      assert.strictEqual(read.storageObject.provider, "local_fake")
      assert.strictEqual(deleted.status, "deleted")
      assert.isFalse(storedText.has(read.storageObject.objectKey))
      assert.deepStrictEqual(requestedProviders, ["local_fake", "local_fake", "local_fake"])
      assert.notProperty(provider, "uploadStorageObjectBlobEffect")
      assert.notProperty(provider, "readStorageObjectBlobTextEffect")
      assert.notProperty(provider, "deleteStorageObjectBlobEffect")
    })
  )

  it.effect("preserves a custom provider error through the generic lifecycle contract", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const providerError = new TestStorageProviderError("s3 upload unavailable")
      const provider: StorageLifecycleProviderService<TestStorageProviderError> = {
        deleteStorageObjectEffect: () => Effect.void,
        readStorageObjectTextEffect: () => Effect.fail(providerError),
        uploadStorageObjectEffect: () => Effect.fail(providerError),
      }
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => provider,
        getRepository: () => repository,
        now: () => stableDate,
      })
      const owner = {
        organizationId: "org_1",
        type: "organization" as const,
      }

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner,
        provider: "s3",
        purpose: "document",
      })
      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner,
          storageObjectId: "obj_1",
        })
      )
      const record = yield* service.getStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })

      assert.strictEqual(error, providerError)
      assert.instanceOf(error, TestStorageProviderError)
      assert.strictEqual(error.provider, "s3")
      assert.strictEqual(record.status, "failed")
    })
  )

  it.effect("classifies injected provider resolution failures as provider errors", () =>
    Effect.gen(function* () {
      const providerError = new TestStorageProviderError("s3 credentials unavailable")
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => Promise.reject(providerError),
        getRepository: () => repository,
      })
      const owner = {
        organizationId: "org_1",
        type: "organization" as const,
      }

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner,
        purpose: "document",
      })
      yield* service.markStorageObjectAvailableEffect({
        owner,
        storageObjectId: "obj_1",
      })
      const error = yield* Effect.flip(
        service.readStorageObjectTextEffect({
          owner,
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(error, StorageProviderResolutionError)
      assert.notInstanceOf(error, StorageObjectRepositoryError)
      assert.strictEqual(error.cause, providerError)
      assert.strictEqual(error.operation, "resolveStorageProviderService")
      assert.isFalse(error.retryable)
    })
  )

  it.effect("allows only one concurrent upload to claim a pending reservation", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = synchronizeInitialUploadReads(memoryRepository)
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })
      const input = {
        body: "hello",
        owner: {
          organizationId: "org_1",
          type: "organization" as const,
        },
        storageObjectId: "obj_1",
      }

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: input.owner,
        purpose: "document",
      })

      const outcomes = yield* Effect.all(
        [
          service.uploadReservedStorageObjectEffect(input),
          service.uploadReservedStorageObjectEffect(input),
        ].map((effect) => effect.pipe(Effect.catch((error) => Effect.succeed(error)))),
        { concurrency: "unbounded" }
      )
      const errors = outcomes.filter(
        (outcome): outcome is StorageObjectInputError => outcome instanceof StorageObjectInputError
      )
      const record = yield* service.getStorageObjectEffect({
        owner: input.owner,
        storageObjectId: input.storageObjectId,
      })

      assert.strictEqual(errors.length, 1)
      assert.strictEqual(errors[0]?.field, "uploadAttemptedAt")
      assert.strictEqual(blobService.uploadCalls.length, 1)
      assert.strictEqual(record.status, "available")
      assert.deepStrictEqual(record.uploadAttemptedAt, stableDate)
    })
  )

  it.effect("uploads ArrayBufferView bodies by snapshotting the viewed bytes", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })
      const buffer = new ArrayBuffer(8)
      const rawBytes = new Uint8Array(buffer)
      rawBytes.set([9, 9, 1, 2, 3, 4, 9, 9])
      const body = new DataView(buffer, 2, 4)
      const viewedBytes = new Uint8Array(buffer, body.byteOffset, body.byteLength)

      yield* service.reserveStorageObjectEffect({
        byteSize: viewedBytes.byteLength,
        checksumSha256: createTestChecksum(viewedBytes),
        contentType: "application/octet-stream",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "upload",
      })

      const result = yield* service.uploadReservedStorageObjectEffect({
        body,
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const uploadCall = getOnlyUploadCall(blobService.uploadCalls)

      assert.strictEqual(uploadCall.body, body)
      assert.strictEqual(uploadCall.maximumSizeInBytes, viewedBytes.byteLength)
      assert.strictEqual(result.storageObject.status, "available")
      assert.strictEqual(result.storageObject.checksumSha256, createTestChecksum(viewedBytes))
    })
  )

  it.effect("rejects upload bodies that do not match reserved byte metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 6,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const record = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageObjectInputError)
      assert.strictEqual(error.field, "byteSize")
      assert.strictEqual(blobService.uploadCalls.length, 0)
      assert.strictEqual(record.status, "pending")
    })
  )

  it.effect("rejects upload bodies that do not match reserved checksum metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        checksumSha256: "wrong_checksum",
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(error, StorageObjectInputError)
      assert.strictEqual(error.field, "checksumSha256")
      assert.strictEqual(blobService.uploadCalls.length, 0)
    })
  )

  it.effect("marks a reserved object failed when provider upload fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService({
        uploadError: new Error("blob unavailable"),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const failedRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(failedRecord.status, "failed")
      assert.deepStrictEqual(failedRecord.availableAt, null)
    })
  )

  it.effect("repairs provider failures after both inline settlement writes fail", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectUploadSettlementUpdates(memoryRepository, 2)
      const uploadCause = new Error("blob unavailable")
      const blobService = createMemoryStorageBlobService({
        uploadError: uploadCause,
      })
      let currentTime = stableDate
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => currentTime,
      })
      const owner = {
        organizationId: "org_1",
        type: "organization" as const,
      }

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner,
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner,
          storageObjectId: "obj_1",
        })
      )
      const repairableRecord = yield* service.getStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })
      const inLeaseRepair = yield* service.repairStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })
      const deleteCallsBeforeDeniedRepair = blobService.deleteCalls.length
      const deniedRepairError = yield* Effect.flip(
        service.repairStorageObjectEffect({
          owner: {
            organizationId: "org_2",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(deniedRepairError, StorageObjectNotFoundError)
      assert.strictEqual(blobService.deleteCalls.length, deleteCallsBeforeDeniedRepair)

      currentTime = afterUploadSettlementLease(stableDate)

      const repaired = yield* service.repairStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })
      const repeated = yield* service.repairStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(error.operation, "uploadStorageObjectBlob")
      assert.strictEqual(error.cause, uploadCause)
      assert.strictEqual(repairableRecord.status, "failed")
      assert.deepStrictEqual(repairableRecord.uploadAttemptedAt, stableDate)
      assert.strictEqual(repairableRecord.uploadSettledAt, null)
      assert.strictEqual(inLeaseRepair.disposition, "repair_pending_upload_settlement")
      assert.strictEqual(inLeaseRepair.providerDeleteAttempted, false)
      assert.strictEqual(repaired.disposition, "deleted_possible_bytes")
      assert.strictEqual(repaired.storageObject.status, "deleted")
      assert.strictEqual(repeated.disposition, "already_deleted")
      assert.strictEqual(repeated.providerDeleteAttempted, false)
      assert.strictEqual(blobService.deleteCalls.length, 1)
    })
  )

  it.effect("surfaces a failed metadata transition after provider upload failure", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "failed")
      const blobService = createMemoryStorageBlobService({
        uploadError: new Error("blob unavailable"),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const pendingRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageObjectRepositoryError)
      assert.strictEqual(error.operation, "updateStorageObjectStatus:failed")
      assert.strictEqual(pendingRecord.status, "pending")
      assert.deepStrictEqual(pendingRecord.availableAt, null)
    })
  )

  it.effect("deletes provider bytes by reserved key before marking metadata deleted", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* service.markStorageObjectAvailableEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      const deletedRecord = yield* service.deleteStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const deleteCall = getOnlyDeleteCall(blobService.deleteCalls)

      assert.strictEqual(deleteCall.objectKey, "orgs/org_1/documents/obj_1/notes.txt")
      assert.strictEqual(deletedRecord.status, "deleted")
      assert.deepStrictEqual(deletedRecord.deletedAt, stableDate)
    })
  )

  it.effect("marks pending objects deleted without deleting provider bytes first", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const deletedRecord = yield* service.deleteStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(deletedRecord.status, "deleted")
      assert.deepStrictEqual(deletedRecord.deletedAt, stableDate)
      assert.strictEqual(blobService.deleteCalls.length, 0)
    })
  )

  it.effect("reports an unattempted reservation disposition without provider deletion", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const result = yield* service.repairStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(result.disposition, "abandoned_unattempted_reservation")
      assert.strictEqual(result.providerDeleteAttempted, false)
      assert.strictEqual(result.storageObject.status, "deleted")
      assert.strictEqual(blobService.deleteCalls.length, 0)
    })
  )

  it.effect("tombstones failed rows without upload markers and makes repair idempotent", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      const failedRecord = yield* service.markStorageObjectFailedEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      const completedRepair = yield* service.repairStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const repeatedRepair = yield* service.repairStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(failedRecord.status, "failed")
      assert.strictEqual(failedRecord.uploadAttemptedAt, null)
      assert.strictEqual(failedRecord.uploadSettledAt, null)
      assert.strictEqual(completedRepair.disposition, "deleted_possible_bytes")
      assert.strictEqual(completedRepair.providerDeleteAttempted, true)
      assert.strictEqual(completedRepair.storageObject.status, "deleted")
      assert.strictEqual(repeatedRepair.disposition, "already_deleted")
      assert.strictEqual(repeatedRepair.providerDeleteAttempted, false)
      assert.strictEqual(blobService.deleteCalls.length, 1)
    })
  )

  it.effect("keeps a raced unsettled upload repairable across repeated deletes", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = racePendingDeleteWithUploadAttempt(memoryRepository)
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const repairableRecord = yield* service.deleteStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const deletedRecord = yield* service.deleteStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(blobService.deleteCalls.length, 1)
      assert.strictEqual(repairableRecord.status, "failed")
      assert.strictEqual(deletedRecord.status, "failed")
      assert.strictEqual(deletedRecord.deletedAt, null)
      assert.strictEqual(deletedRecord.uploadSettledAt, null)
    })
  )

  it.effect("cleans up uploaded bytes when final metadata transition loses to delete", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = rejectAvailableTransitionAsDeleted(memoryRepository)
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const deletedRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const uploadCall = getOnlyUploadCall(blobService.uploadCalls)
      const deleteCall = getOnlyDeleteCall(blobService.deleteCalls)

      assert.instanceOf(error, StorageObjectInputError)
      assert.strictEqual(error.field, "status")
      assert.strictEqual(uploadCall.objectKey, "orgs/org_1/documents/obj_1/notes.txt")
      assert.strictEqual(deleteCall.objectKey, "orgs/org_1/documents/obj_1/notes.txt")
      assert.strictEqual(deletedRecord.status, "deleted")
    })
  )

  it.effect("fails loudly when uploaded bytes cannot be marked available", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "available")
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const pendingRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageObjectRepositoryError)
      assert.strictEqual(error.operation, "updateStorageObjectStatus:available")
      assert.strictEqual(blobService.uploadCalls.length, 1)
      assert.strictEqual(blobService.deleteCalls.length, 0)
      assert.strictEqual(pendingRecord.status, "pending")
      assert.deepStrictEqual(pendingRecord.uploadAttemptedAt, stableDate)
    })
  )

  it.effect("repairs successful uploads after both inline settlement writes fail", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectUploadSettlementUpdates(memoryRepository, 2)
      const blobService = createMemoryStorageBlobService()
      let currentTime = stableDate
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => currentTime,
      })
      const owner = {
        organizationId: "org_1",
        type: "organization" as const,
      }

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner,
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner,
          storageObjectId: "obj_1",
        })
      )
      const repairableRecord = yield* service.getStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })
      const inLeaseRepair = yield* service.repairStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })

      currentTime = afterUploadSettlementLease(stableDate)

      const repaired = yield* service.repairStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })
      const repeated = yield* service.repairStorageObjectEffect({
        owner,
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageObjectRepositoryError)
      assert.strictEqual(error.operation, "updateStorageObjectStatus:uploadSettled")
      assert.strictEqual(blobService.uploadCalls.length, 1)
      assert.strictEqual(repairableRecord.status, "failed")
      assert.deepStrictEqual(repairableRecord.uploadAttemptedAt, stableDate)
      assert.strictEqual(repairableRecord.uploadSettledAt, null)
      assert.strictEqual(inLeaseRepair.disposition, "repair_pending_upload_settlement")
      assert.strictEqual(inLeaseRepair.providerDeleteAttempted, false)
      assert.strictEqual(repaired.disposition, "deleted_possible_bytes")
      assert.strictEqual(repaired.storageObject.status, "deleted")
      assert.strictEqual(repeated.disposition, "already_deleted")
      assert.strictEqual(repeated.providerDeleteAttempted, false)
      assert.strictEqual(blobService.deleteCalls.length, 1)
    })
  )

  it.effect("repairs a possible uploaded orphan by deleting bytes and tombstoning metadata", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "available")
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      const result = yield* service.repairStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const repeated = yield* service.repairStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const completed = yield* service.repairStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(result.disposition, "deleted_possible_bytes")
      assert.strictEqual(result.providerDeleteAttempted, true)
      assert.strictEqual(result.storageObject.status, "deleted")
      assert.deepStrictEqual(result.storageObject.uploadSettledAt, stableDate)
      assert.strictEqual(repeated.disposition, "already_deleted")
      assert.strictEqual(repeated.providerDeleteAttempted, false)
      assert.strictEqual(completed.disposition, "already_deleted")
      assert.strictEqual(completed.providerDeleteAttempted, false)
      assert.strictEqual(blobService.deleteCalls.length, 1)
    })
  )

  it.effect("keeps possible bytes discoverable when repair deletion fails", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "available")
      const blobService = createMemoryStorageBlobService({
        deleteError: new Error("provider unavailable"),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      const error = yield* Effect.flip(
        service.repairStorageObjectEffect({
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const record = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(record.status, "failed")
      assert.deepStrictEqual(record.uploadAttemptedAt, stableDate)
      assert.strictEqual(blobService.deleteCalls.length, 1)
    })
  )

  it("keeps an in-flight upload repairable until uploader cleanup settles", async () => {
    const repository = createMemoryStorageObjectRepository()
    const blobService = createInFlightUploadRepairBlobService()
    const service = createStorageService({
      createId: () => "obj_1",
      getBlobService: () => blobService.service,
      getRepository: () => repository,
      now: () => stableDate,
    })
    const owner = {
      organizationId: "org_1",
      type: "organization",
    } as const

    await Effect.runPromise(
      service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner,
        purpose: "document",
      })
    )

    const uploadResult = Effect.runPromise(
      service.uploadReservedStorageObjectEffect({
        body: "hello",
        owner,
        storageObjectId: "obj_1",
      })
    ).then(
      () => null,
      (error: unknown) => error
    )

    await blobService.uploadStarted

    const claimedRepair = await Effect.runPromise(
      service.repairStorageObjectEffect({ owner, storageObjectId: "obj_1" })
    )

    assert.strictEqual(claimedRepair.disposition, "repair_pending_upload_settlement")
    assert.strictEqual(claimedRepair.providerDeleteAttempted, true)
    assert.strictEqual(claimedRepair.storageObject.status, "failed")
    assert.strictEqual(claimedRepair.storageObject.uploadSettledAt, null)

    const repeatedWhileInFlight = await Effect.runPromise(
      service.repairStorageObjectEffect({ owner, storageObjectId: "obj_1" })
    )
    const stillRepairableRecord = await Effect.runPromise(
      service.getStorageObjectEffect({ owner, storageObjectId: "obj_1" })
    )

    assert.strictEqual(repeatedWhileInFlight.disposition, "repair_pending_upload_settlement")
    assert.strictEqual(repeatedWhileInFlight.providerDeleteAttempted, false)
    assert.strictEqual(stillRepairableRecord.status, "failed")
    assert.strictEqual(stillRepairableRecord.uploadSettledAt, null)
    assert.strictEqual(blobService.deleteCalls.length, 1)

    blobService.releaseUpload()

    const uploadError = await uploadResult
    const repairableRecord = await Effect.runPromise(
      service.getStorageObjectEffect({ owner, storageObjectId: "obj_1" })
    )

    assert.instanceOf(uploadError, StorageBlobProviderError)
    assert.strictEqual(repairableRecord.status, "failed")
    assert.deepStrictEqual(repairableRecord.uploadAttemptedAt, stableDate)
    assert.deepStrictEqual(repairableRecord.uploadSettledAt, stableDate)
    assert.strictEqual(blobService.deleteCalls.length, 2)

    const completedRepair = await Effect.runPromise(
      service.repairStorageObjectEffect({ owner, storageObjectId: "obj_1" })
    )

    assert.strictEqual(completedRepair.disposition, "deleted_possible_bytes")
    assert.strictEqual(completedRepair.storageObject.status, "deleted")
    assert.strictEqual(blobService.deleteCalls.length, 3)
  })

  it.effect("does not call the provider when upload-attempt persistence fails", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "pending")
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(error, StorageObjectRepositoryError)
      assert.strictEqual(error.operation, "updateStorageObjectStatus:pending")
      assert.strictEqual(blobService.uploadCalls.length, 0)
    })
  )

  it.effect("rejects a blind upload retry while possible bytes require repair", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "available")
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(error, StorageObjectInputError)
      assert.strictEqual(error.field, "uploadAttemptedAt")
      assert.strictEqual(blobService.uploadCalls.length, 1)
    })
  )

  it.effect("surfaces provider cleanup failure after an upload loses to delete", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = rejectAvailableTransitionAsDeleted(memoryRepository)
      const blobService = createMemoryStorageBlobService({
        deleteError: new Error("blob cleanup unavailable"),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const deletedRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(error.operation, "deleteStorageObjectBlob")
      assert.strictEqual(blobService.uploadCalls.length, 1)
      assert.strictEqual(blobService.deleteCalls.length, 1)
      assert.strictEqual(deletedRecord.status, "deleted")
    })
  )

  it.effect("leaves metadata non-deleted when provider deletion fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService({
        deleteError: new Error("blob delete unavailable"),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* service.markStorageObjectAvailableEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      const error = yield* Effect.flip(
        service.deleteStorageObjectEffect({
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const availableRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(error.operation, "deleteStorageObjectBlob")
      assert.strictEqual(blobService.deleteCalls.length, 1)
      assert.strictEqual(availableRecord.status, "available")
    })
  )

  it.effect("fails loudly when deleted bytes cannot be tombstoned", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryStorageObjectRepository()
      const repository = failStorageObjectStatusUpdate(memoryRepository, "deleted")
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* service.markStorageObjectAvailableEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      const error = yield* Effect.flip(
        service.deleteStorageObjectEffect({
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const availableRecord = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(error, StorageObjectRepositoryError)
      assert.strictEqual(error.operation, "updateStorageObjectStatus:deleted")
      assert.strictEqual(blobService.deleteCalls.length, 1)
      assert.strictEqual(availableRecord.status, "available")
    })
  )

  it.effect("allows metadata-only deletion when the caller owns byte cleanup", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService({
        deleteError: new Error("provider deletion must not be called"),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* service.markStorageObjectAvailableEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      const deletedRecord = yield* service.markStorageObjectDeletedEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(blobService.deleteCalls.length, 0)
      assert.strictEqual(deletedRecord.status, "deleted")
    })
  )

  it.effect("reads available storage object text through owner-scoped metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService({
        textByObjectKey: new Map([["orgs/org_1/documents/obj_1/notes.txt", "hello\nworld"]]),
      })
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 11,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
      yield* service.markStorageObjectAvailableEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      const result = yield* service.readStorageObjectTextEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const readCall = getOnlyReadCall(blobService.readCalls)

      assert.strictEqual(readCall.objectKey, "orgs/org_1/documents/obj_1/notes.txt")
      assert.strictEqual(result.contentText, "hello\nworld")
      assert.strictEqual(result.storageObject.id, "obj_1")
    })
  )

  it.effect("rejects byte operations for unsupported providers without an injected service", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "notes.txt",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        provider: "s3",
        purpose: "document",
      })
      const uploadError = yield* Effect.flip(
        service.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      yield* service.markStorageObjectAvailableEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const readError = yield* Effect.flip(
        service.readStorageObjectTextEffect({
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const deleteError = yield* Effect.flip(
        service.deleteStorageObjectEffect({
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(uploadError, StorageObjectInputError)
      assert.strictEqual(uploadError.field, "provider")
      assert.instanceOf(readError, StorageObjectInputError)
      assert.strictEqual(readError.field, "provider")
      assert.instanceOf(deleteError, StorageObjectInputError)
      assert.strictEqual(deleteError.field, "provider")
    })
  )

  it.effect("rejects text reads for unavailable storage objects", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const blobService = createMemoryStorageBlobService()
      const service = createStorageService({
        createId: () => "obj_1",
        getBlobService: () => blobService.service,
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 11,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })

      const error = yield* Effect.flip(
        service.readStorageObjectTextEffect({
          owner: {
            organizationId: "org_1",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(error, StorageObjectInputError)
      assert.strictEqual(error.field, "status")
      assert.strictEqual(blobService.readCalls.length, 0)
    })
  )

  it.effect("marks storage objects available with checksum metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "text/plain",
        owner: {
          type: "system",
        },
        purpose: "upload",
      })
      const record = yield* service.markStorageObjectAvailableEffect({
        checksumSha256: "abc123",
        owner: {
          type: "system",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(record.status, "available")
      assert.strictEqual(record.checksumSha256, "abc123")
      assert.deepStrictEqual(record.availableAt, stableDate)
      assert.deepStrictEqual(record.deletedAt, null)
    })
  )

  it.effect("marks pending storage objects failed", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "text/plain",
        owner: {
          type: "system",
        },
        purpose: "upload",
      })
      const record = yield* service.markStorageObjectFailedEffect({
        owner: {
          type: "system",
        },
        storageObjectId: "obj_1",
      })

      assert.strictEqual(record.status, "failed")
      assert.deepStrictEqual(record.availableAt, null)
      assert.deepStrictEqual(record.deletedAt, null)
    })
  )

  it.effect("rejects invalid storage object lifecycle transitions", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "text/plain",
        owner: {
          type: "system",
        },
        purpose: "upload",
      })
      yield* service.markStorageObjectFailedEffect({
        owner: {
          type: "system",
        },
        storageObjectId: "obj_1",
      })
      const error = yield* Effect.flip(
        service.markStorageObjectAvailableEffect({
          owner: {
            type: "system",
          },
          storageObjectId: "obj_1",
        })
      )

      assert.instanceOf(error, StorageObjectInputError)
      assert.strictEqual(error.field, "status")
    })
  )

  it.effect("gets and lists storage object metadata through owner input", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: createIdSequence(["obj_1", "obj_2"]),
        getRepository: () => repository,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "upload",
      })
      yield* service.reserveStorageObjectEffect({
        byteSize: 20,
        contentType: "text/csv",
        owner: {
          organizationId: "org_2",
          type: "organization",
        },
        purpose: "export",
      })

      const record = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })
      const list = yield* service.listStorageObjectsEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
      })

      assert.strictEqual(record.id, "obj_1")
      assert.deepStrictEqual(
        list.map((item) => item.id),
        ["obj_1"]
      )
    })
  )

  it.effect("requires owner scope for reads and lifecycle transitions", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: () => "obj_1",
        getRepository: () => repository,
        now: () => stableDate,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "upload",
      })

      const getError = yield* Effect.flip(
        service.getStorageObjectEffect({
          owner: {
            organizationId: "org_2",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const updateError = yield* Effect.flip(
        service.markStorageObjectAvailableEffect({
          owner: {
            organizationId: "org_2",
            type: "organization",
          },
          storageObjectId: "obj_1",
        })
      )
      const record = yield* service.getStorageObjectEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        storageObjectId: "obj_1",
      })

      assert.instanceOf(getError, StorageObjectNotFoundError)
      assert.instanceOf(updateError, StorageObjectNotFoundError)
      assert.strictEqual(record.status, "pending")
    })
  )

  it.effect("keeps list queries scoped to the normalized organization", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const service = createStorageService({
        createId: createIdSequence(["obj_1", "obj_2", "obj_3"]),
        getRepository: () => repository,
      })

      yield* service.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "text/plain",
        owner: {
          organizationId: "org_1",
          type: "system",
        },
        purpose: "upload",
      })
      yield* service.reserveStorageObjectEffect({
        byteSize: 20,
        contentType: "text/csv",
        owner: {
          organizationId: "org_2",
          type: "system",
        },
        purpose: "export",
      })
      yield* service.reserveStorageObjectEffect({
        byteSize: 30,
        contentType: "application/json",
        owner: {
          type: "system",
        },
        purpose: "ai_artifact",
      })

      const orgScopedList = yield* service.listStorageObjectsEffect({
        owner: {
          organizationId: "org_1",
          type: "system",
        },
      })
      const globalList = yield* service.listStorageObjectsEffect({
        owner: {
          type: "system",
        },
      })

      assert.deepStrictEqual(
        orgScopedList.map((item) => item.id),
        ["obj_1"]
      )
      assert.deepStrictEqual(
        globalList.map((item) => item.id),
        ["obj_3"]
      )
    })
  )

  it.effect("fails with typed errors for invalid reservations", () =>
    Effect.gen(function* () {
      const service = createStorageService({
        getRepository: () => createMemoryStorageObjectRepository(),
      })
      const error = yield* Effect.flip(
        service.reserveStorageObjectEffect({
          byteSize: -1,
          contentType: "text/plain",
          owner: {
            type: "system",
          },
          purpose: "upload",
        })
      )

      assert.instanceOf(error, StorageObjectInputError)
    })
  )

  it.effect("validates custom object keys during reservation", () =>
    Effect.gen(function* () {
      const service = createStorageService({
        getRepository: () => createMemoryStorageObjectRepository(),
      })
      const error = yield* Effect.flip(
        service.reserveStorageObjectEffect({
          byteSize: 1,
          contentType: "text/plain",
          objectKey: "/invalid/key",
          owner: {
            type: "system",
          },
          purpose: "upload",
        })
      )

      assert.instanceOf(error, StorageBlobKeyError)
      assert.strictEqual(error.field, "objectKey")
    })
  )

  it.effect("fails when marking a missing object deleted", () =>
    Effect.gen(function* () {
      const service = createStorageService({
        getRepository: () => createMemoryStorageObjectRepository(),
      })
      const error = yield* Effect.flip(
        service.markStorageObjectDeletedEffect({
          owner: {
            type: "system",
          },
          storageObjectId: "obj_missing",
        })
      )

      assert.instanceOf(error, StorageObjectNotFoundError)
    })
  )
})

const stableDate = new Date("2026-05-20T00:00:00.000Z")

function afterUploadSettlementLease(startedAt: Date): Date {
  return new Date(startedAt.getTime() + STORAGE_UPLOAD_SETTLEMENT_LEASE_MS + 1)
}

function createTestChecksum(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex")
}

function createIdSequence(ids: string[]): () => string {
  let index = 0

  return () => {
    const id = ids[index]

    if (id === undefined || id.length === 0) {
      throw new Error("Test id sequence exhausted.")
    }

    index += 1

    return id
  }
}

function createMemoryStorageObjectRepository(): StorageObjectRepository {
  const records = new Map<string, StorageObjectRecord>()

  return {
    createStorageObjectEffect: (input) =>
      Effect.sync(() => {
        const record = createStorageObjectRecord(input)

        records.set(record.id, record)

        return record
      }),
    findStorageObjectByIdEffect: (input) =>
      Effect.sync(() => {
        const record = records.get(input.storageObjectId)

        return record && storageObjectMatchesScope(record, input) ? record : null
      }),
    listStorageObjectsEffect: (input) =>
      Effect.sync(() =>
        [...records.values()].filter(
          (record) =>
            record.organizationId === input.organizationId &&
            record.ownerId === input.ownerId &&
            record.ownerType === input.ownerType
        )
      ),
    updateStorageObjectStatusEffect: (input) =>
      Effect.sync(() => {
        const record = records.get(input.storageObjectId)

        if (!record || !storageObjectMatchesScope(record, input)) {
          return null
        }

        if (input.expectedStatus && record.status !== input.expectedStatus) {
          return null
        }

        if (
          input.expectedUploadAttemptedAt !== undefined &&
          record.uploadAttemptedAt?.getTime() !== input.expectedUploadAttemptedAt?.getTime()
        ) {
          return null
        }

        if (
          input.expectedUploadSettledAt !== undefined &&
          record.uploadSettledAt?.getTime() !== input.expectedUploadSettledAt?.getTime()
        ) {
          return null
        }

        const updated = updateStorageObjectRecord(record, input)

        records.set(record.id, updated)

        return updated
      }),
  }
}

function synchronizeInitialUploadReads(
  repository: StorageObjectRepository
): StorageObjectRepository {
  let findCount = 0
  let releaseFirstPair: () => void = () => undefined
  let releaseSecondPair: () => void = () => undefined
  const firstPair = new Promise<void>((resolve) => {
    releaseFirstPair = resolve
  })
  const secondPair = new Promise<void>((resolve) => {
    releaseSecondPair = resolve
  })

  return {
    ...repository,
    findStorageObjectByIdEffect: (input) =>
      Effect.gen(function* () {
        const record = yield* repository.findStorageObjectByIdEffect(input)
        findCount += 1

        if (findCount === 2) {
          releaseFirstPair()
        } else if (findCount === 4) {
          releaseSecondPair()
        }

        if (findCount <= 2) {
          yield* Effect.promise(() => firstPair)
        } else if (findCount <= 4) {
          yield* Effect.promise(() => secondPair)
        }

        return record
      }),
  }
}

function rejectAvailableTransitionAsDeleted(
  repository: StorageObjectRepository
): StorageObjectRepository {
  return {
    ...repository,
    updateStorageObjectStatusEffect: (input) => {
      if (input.status !== "available" || input.expectedStatus !== "pending") {
        return repository.updateStorageObjectStatusEffect(input)
      }

      return Effect.gen(function* () {
        yield* repository.updateStorageObjectStatusEffect({
          ...input,
          availableAt: null,
          deletedAt: stableDate,
          status: "deleted",
        })

        return null
      })
    },
  }
}

function racePendingDeleteWithUploadAttempt(
  repository: StorageObjectRepository
): StorageObjectRepository {
  return {
    ...repository,
    updateStorageObjectStatusEffect: (input) => {
      if (input.status !== "deleted" || input.expectedStatus !== "pending") {
        return repository.updateStorageObjectStatusEffect(input)
      }

      return Effect.gen(function* () {
        yield* repository.updateStorageObjectStatusEffect({
          ...input,
          availableAt: null,
          deletedAt: null,
          expectedUploadAttemptedAt: null,
          status: "pending",
          uploadAttemptedAt: stableDate,
        })

        return yield* repository.updateStorageObjectStatusEffect(input)
      })
    },
  }
}

function failStorageObjectStatusUpdate(
  repository: StorageObjectRepository,
  status: StorageObjectRecord["status"]
): StorageObjectRepository {
  return {
    ...repository,
    updateStorageObjectStatusEffect: (input) => {
      if (input.status !== status) {
        return repository.updateStorageObjectStatusEffect(input)
      }

      return Effect.fail(
        new StorageObjectRepositoryError({
          cause: new Error(`test ${status} transition failure`),
          operation: `updateStorageObjectStatus:${status}`,
        })
      )
    },
  }
}

function failStorageObjectUploadSettlementUpdates(
  repository: StorageObjectRepository,
  failureCount: number
): StorageObjectRepository {
  let remainingFailures = failureCount

  return {
    ...repository,
    updateStorageObjectStatusEffect: (input) => {
      if (
        remainingFailures > 0 &&
        input.expectedUploadSettledAt === null &&
        input.uploadSettledAt !== undefined
      ) {
        remainingFailures -= 1

        return Effect.fail(
          new StorageObjectRepositoryError({
            cause: new Error("test upload settlement transition failure"),
            operation: "updateStorageObjectStatus:uploadSettled",
          })
        )
      }

      return repository.updateStorageObjectStatusEffect(input)
    },
  }
}

function storageObjectMatchesScope(
  record: StorageObjectRecord,
  input: {
    readonly organizationId: string | null
    readonly ownerId: string
    readonly ownerType: string
  }
): boolean {
  return (
    record.organizationId === input.organizationId &&
    record.ownerId === input.ownerId &&
    record.ownerType === input.ownerType
  )
}

function createStorageObjectRecord(input: CreateStorageObjectRecordInput): StorageObjectRecord {
  return {
    availableAt: null,
    bucket: input.bucket ?? "default",
    byteSize: input.byteSize,
    checksumSha256: input.checksumSha256 ?? null,
    contentType: input.contentType,
    createdAt: stableDate,
    createdByUserId: input.createdByUserId ?? null,
    deletedAt: null,
    id: input.id,
    objectKey: input.objectKey,
    organizationId: input.organizationId ?? null,
    originalFilename: input.originalFilename ?? null,
    ownerId: input.ownerId,
    ownerType: input.ownerType,
    provider: input.provider ?? "vercel_blob",
    purpose: input.purpose,
    status: input.status ?? "pending",
    uploadAttemptedAt: null,
    uploadSettledAt: null,
    updatedAt: stableDate,
    visibility: input.visibility ?? "private",
  }
}

function updateStorageObjectRecord(
  record: StorageObjectRecord,
  input: UpdateStorageObjectStatusInput
): StorageObjectRecord {
  return {
    ...record,
    availableAt: input.availableAt === undefined ? record.availableAt : input.availableAt,
    checksumSha256:
      input.checksumSha256 === undefined ? record.checksumSha256 : input.checksumSha256,
    deletedAt: input.deletedAt === undefined ? record.deletedAt : input.deletedAt,
    status: input.status,
    uploadAttemptedAt:
      input.uploadAttemptedAt === undefined ? record.uploadAttemptedAt : input.uploadAttemptedAt,
    uploadSettledAt:
      input.uploadSettledAt === undefined ? record.uploadSettledAt : input.uploadSettledAt,
    updatedAt: stableDate,
  }
}

type UploadCall = UploadStorageProviderObjectInput<StorageProviderBody>
type DeleteCall = DeleteStorageProviderObjectInput
type ReadCall = ReadStorageProviderObjectTextInput

function createMemoryStorageBlobService(
  options: {
    readonly deleteError?: unknown
    readonly readError?: unknown
    readonly textByObjectKey?: ReadonlyMap<string, string>
    readonly uploadError?: unknown
  } = {}
): {
  readonly deleteCalls: DeleteCall[]
  readonly readCalls: ReadCall[]
  readonly service: StorageLifecycleProviderService
  readonly uploadCalls: UploadCall[]
} {
  const deleteCalls: DeleteCall[] = []
  const readCalls: ReadCall[] = []
  const uploadCalls: UploadCall[] = []
  const deleteEffect: StorageLifecycleProviderService["deleteStorageObjectEffect"] = (input) => {
    deleteCalls.push(input)

    if (options.deleteError !== undefined) {
      return Effect.fail(
        new StorageBlobProviderError({
          cause: options.deleteError,
          objectKey: input.objectKey,
          operation: "deleteStorageObjectBlob",
        })
      )
    }

    return Effect.void
  }
  const readEffect: StorageLifecycleProviderService["readStorageObjectTextEffect"] = (input) => {
    if (options.readError !== undefined) {
      return Effect.fail(
        new StorageBlobProviderError({
          cause: options.readError,
          objectKey: input.objectKey,
          operation: "readStorageObjectBlobText",
        })
      )
    }

    return Effect.gen(function* () {
      readCalls.push(input)
      const contentText = options.textByObjectKey?.get(input.objectKey)

      if (contentText === undefined) {
        return yield* Effect.fail(
          new StorageBlobNotFoundError({
            objectKey: input.objectKey,
          })
        )
      }

      return createStorageTextResult(input.objectKey, contentText)
    })
  }
  const uploadEffect: StorageLifecycleProviderService["uploadStorageObjectEffect"] = (input) => {
    if (options.uploadError !== undefined) {
      return Effect.fail(
        new StorageBlobProviderError({
          cause: options.uploadError,
          objectKey: input.objectKey,
          operation: "uploadStorageObjectBlob",
        })
      )
    }

    return Effect.sync(() => {
      uploadCalls.push(input)

      return createStorageUploadResult(input.objectKey, input.contentType)
    })
  }
  return {
    deleteCalls,
    readCalls,
    service: {
      deleteStorageObjectEffect: deleteEffect,
      readStorageObjectTextEffect: readEffect,
      uploadStorageObjectEffect: uploadEffect,
    },
    uploadCalls,
  }
}

function createInFlightUploadRepairBlobService(): {
  readonly deleteCalls: DeleteCall[]
  readonly releaseUpload: () => void
  readonly service: StorageLifecycleProviderService
  readonly uploadStarted: Promise<void>
} {
  const deleteCalls: DeleteCall[] = []
  let releaseUpload: () => void = () => undefined
  let reportUploadStarted: () => void = () => undefined
  const uploadReleased = new Promise<void>((resolve) => {
    releaseUpload = resolve
  })
  const uploadStarted = new Promise<void>((resolve) => {
    reportUploadStarted = resolve
  })
  const deleteEffect: StorageLifecycleProviderService["deleteStorageObjectEffect"] = (input) => {
    deleteCalls.push(input)

    if (deleteCalls.length === 2) {
      return Effect.fail(
        new StorageBlobProviderError({
          cause: new Error("uploader cleanup unavailable"),
          objectKey: input.objectKey,
          operation: "deleteStorageObjectBlob",
        })
      )
    }

    return Effect.void
  }
  const uploadEffect: StorageLifecycleProviderService["uploadStorageObjectEffect"] = (input) =>
    Effect.promise(async () => {
      reportUploadStarted()
      await uploadReleased

      return createStorageUploadResult(input.objectKey, input.contentType)
    })
  return {
    deleteCalls,
    releaseUpload,
    service: {
      deleteStorageObjectEffect: deleteEffect,
      readStorageObjectTextEffect: () => Effect.die("read is not used in this test"),
      uploadStorageObjectEffect: uploadEffect,
    },
    uploadStarted,
  }
}

function createStorageTextResult(
  objectKey: string,
  contentText: string
): StorageProviderTextResult {
  return {
    byteSize: new TextEncoder().encode(contentText).length,
    contentText,
    contentType: "text/plain",
    etag: `etag_${objectKey}`,
  }
}

class TestStorageProviderError extends Error {
  readonly _tag = "TestStorageProviderError"
  readonly provider = "s3"
}

function createStorageUploadResult(
  objectKey: string,
  contentType = "application/octet-stream"
): StorageProviderUploadResult {
  return {
    contentDisposition: "inline",
    contentType,
    downloadUrl: `https://blob.example/${objectKey}?download=1`,
    etag: "etag_1",
    pathname: objectKey,
    url: `https://blob.example/${objectKey}`,
  }
}

function getOnlyUploadCall(calls: UploadCall[]): UploadCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one upload call.")
  }

  return call
}

function getOnlyReadCall(calls: ReadCall[]): ReadCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one read call.")
  }

  return call
}

function getOnlyDeleteCall(calls: DeleteCall[]): DeleteCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one delete call.")
  }

  return call
}
