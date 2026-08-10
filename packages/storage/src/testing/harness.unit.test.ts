import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { StorageObjectNotFoundError, StorageProviderResolutionError } from "../errors.js"
import { createStorageTestHarness } from "./harness.js"
import { buildStorageObjectRecord } from "./factories/index.js"
import { storageTestDate } from "./types.js"

const organizationOwner = {
  organizationId: "org_storage_test",
  type: "organization" as const,
}

describe("createStorageTestHarness", () => {
  it.effect("runs the real service lifecycle without a database or provider environment", () =>
    Effect.gen(function* () {
      const { storageRepository, storageService } = createStorageTestHarness()
      const reserved = yield* storageService.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "proof.txt",
        owner: organizationOwner,
        purpose: "document",
      })
      const uploaded = yield* storageService.uploadReservedStorageObjectEffect({
        body: "hello",
        owner: organizationOwner,
        storageObjectId: reserved.id,
      })
      const read = yield* storageService.readStorageObjectTextEffect({
        owner: organizationOwner,
        storageObjectId: reserved.id,
      })
      const listed = yield* storageService.listStorageObjectsEffect({ owner: organizationOwner })
      const wrongOwnerError = yield* Effect.flip(
        storageService.getStorageObjectEffect({
          owner: {
            organizationId: "org_other",
            type: "organization",
          },
          storageObjectId: reserved.id,
        })
      )

      uploaded.storageObject.status = "failed"
      uploaded.storageObject.uploadSettledAt?.setUTCFullYear(2030)

      const stored = yield* storageRepository.findStorageObjectByIdEffect({
        organizationId: organizationOwner.organizationId,
        ownerId: organizationOwner.organizationId,
        ownerType: organizationOwner.type,
        storageObjectId: reserved.id,
      })
      const deleted = yield* storageService.deleteStorageObjectEffect({
        owner: organizationOwner,
        storageObjectId: reserved.id,
      })
      const abandoned = yield* storageService.reserveStorageObjectEffect({
        byteSize: 0,
        contentType: "text/plain",
        owner: organizationOwner,
        purpose: "document",
      })
      const repaired = yield* storageService.repairStorageObjectEffect({
        owner: organizationOwner,
        storageObjectId: abandoned.id,
      })

      assert.strictEqual(reserved.id, "obj_storage_test_1")
      assert.strictEqual(reserved.provider, "vercel_blob")
      assert.strictEqual(uploaded.storageObject.status, "failed")
      assert.strictEqual(stored?.status, "available")
      assert.strictEqual(stored?.uploadAttemptedAt?.getTime(), storageTestDate.getTime())
      assert.strictEqual(stored?.uploadSettledAt?.getTime(), storageTestDate.getTime())
      assert.strictEqual(read.contentText, "hello")
      assert.deepStrictEqual(
        listed.map((record) => record.id),
        [reserved.id]
      )
      assert.instanceOf(wrongOwnerError, StorageObjectNotFoundError)
      assert.strictEqual(deleted.status, "deleted")
      assert.strictEqual(abandoned.id, "obj_storage_test_2")
      assert.strictEqual(repaired.disposition, "abandoned_unattempted_reservation")
      assert.strictEqual(repaired.providerDeleteAttempted, false)
      assert.strictEqual(repaired.storageObject.status, "deleted")
    })
  )

  it.effect("continues deterministic ids after seeded harness records", () =>
    Effect.gen(function* () {
      const seeded = buildStorageObjectRecord({
        id: "obj_storage_test_9007199254740992",
        provider: "vercel_blob",
      })
      const { storageService } = createStorageTestHarness({ records: [seeded] })
      const reserved = yield* storageService.reserveStorageObjectEffect({
        byteSize: 0,
        contentType: "text/plain",
        owner: organizationOwner,
        purpose: "document",
      })

      assert.strictEqual(reserved.id, "obj_storage_test_9007199254740993")
    })
  )

  it.effect("does not present memory bytes as a new durable provider", () =>
    Effect.gen(function* () {
      const { storageService } = createStorageTestHarness()
      const reserved = yield* storageService.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        owner: organizationOwner,
        provider: "local_fake",
        purpose: "document",
      })
      const error = yield* Effect.flip(
        storageService.uploadReservedStorageObjectEffect({
          body: "hello",
          owner: organizationOwner,
          storageObjectId: reserved.id,
        })
      )

      assert.instanceOf(error, StorageProviderResolutionError)
    })
  )
})
