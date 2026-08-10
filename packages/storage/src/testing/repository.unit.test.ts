import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { StorageObjectRepositoryError } from "../errors.js"
import { buildCreateStorageObjectRecordInput, buildStorageObjectRecord } from "./factories/index.js"
import { createMemoryStorageObjectRepository } from "./repository.js"
import { storageTestDate } from "./types.js"

describe("memory storage object repository", () => {
  it.effect("isolates seeded, created, and returned records from consumer mutation", () =>
    Effect.gen(function* () {
      const expectedTimestamp = storageTestDate.getTime()
      const seeded = buildStorageObjectRecord({
        createdAt: new Date(expectedTimestamp),
        id: "obj_seeded",
        provider: "vercel_blob",
        updatedAt: new Date(expectedTimestamp),
      })
      const repository = createMemoryStorageObjectRepository({ records: [seeded] })

      seeded.status = "deleted"
      seeded.createdAt.setUTCFullYear(2030)

      const created = yield* repository.createStorageObjectEffect(
        buildCreateStorageObjectRecordInput({
          id: "obj_created",
          objectKey: "orgs/org_storage_test/documents/obj_created/source.txt",
          provider: "vercel_blob",
        })
      )

      created.status = "deleted"
      created.createdAt.setUTCFullYear(2031)

      const seededRead = yield* repository.findStorageObjectByIdEffect(
        organizationScope("obj_seeded")
      )
      const createdRead = yield* repository.findStorageObjectByIdEffect(
        organizationScope("obj_created")
      )

      assert.strictEqual(seededRead?.status, "pending")
      assert.strictEqual(seededRead?.createdAt.getTime(), expectedTimestamp)
      assert.strictEqual(createdRead?.status, "pending")
      assert.strictEqual(createdRead?.createdAt.getTime(), expectedTimestamp)
      assert.notStrictEqual(seededRead, seeded)
      assert.notStrictEqual(createdRead, created)
      assert.notStrictEqual(createdRead?.createdAt, storageTestDate)
    })
  )

  it.effect("enforces exact owner scope and production list ordering", () =>
    Effect.gen(function* () {
      const timestamps = [
        new Date("2026-01-01T00:00:00.000Z"),
        new Date("2026-01-02T00:00:00.000Z"),
        new Date("2026-01-03T00:00:00.000Z"),
      ]
      let timestampIndex = 0
      const repository = createMemoryStorageObjectRepository({
        now: () => timestamps[timestampIndex++] ?? storageTestDate,
      })

      for (const input of [
        buildCreateStorageObjectRecordInput({
          id: "obj_org_first",
          objectKey: "orgs/org_storage_test/documents/obj_org_first/source.txt",
          provider: "vercel_blob",
        }),
        buildCreateStorageObjectRecordInput({
          id: "obj_org_second",
          objectKey: "orgs/org_storage_test/documents/obj_org_second/source.txt",
          provider: "vercel_blob",
        }),
        buildCreateStorageObjectRecordInput({
          id: "obj_user",
          objectKey: "users/user_storage_test/documents/obj_user/source.txt",
          organizationId: "org_storage_test",
          ownerId: "user_storage_test",
          ownerType: "user",
          provider: "vercel_blob",
        }),
      ]) {
        yield* repository.createStorageObjectEffect(input)
      }

      const records = yield* repository.listStorageObjectsEffect({
        organizationId: "org_storage_test",
        ownerId: "org_storage_test",
        ownerType: "organization",
      })
      const wrongOrganization = yield* repository.findStorageObjectByIdEffect({
        ...organizationScope("obj_org_first"),
        organizationId: "org_other",
        ownerId: "org_other",
      })
      const wrongOwnerType = yield* repository.findStorageObjectByIdEffect({
        ...organizationScope("obj_org_first"),
        ownerType: "user",
      })

      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["obj_org_second", "obj_org_first"]
      )
      assert.strictEqual(wrongOrganization, null)
      assert.strictEqual(wrongOwnerType, null)
    })
  )

  it.effect("preserves status and upload settlement compare-and-set behavior", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const input = buildCreateStorageObjectRecordInput({
        id: "obj_lifecycle",
        objectKey: "orgs/org_storage_test/documents/obj_lifecycle/source.txt",
        provider: "vercel_blob",
      })
      const attemptedAt = new Date("2026-01-01T00:01:00.000Z")
      const settledAt = new Date("2026-01-01T00:02:00.000Z")

      yield* repository.createStorageObjectEffect(input)

      const wrongStatus = yield* repository.updateStorageObjectStatusEffect({
        ...organizationScope(input.id),
        expectedStatus: "available",
        status: "failed",
      })
      const attempted = yield* repository.updateStorageObjectStatusEffect({
        ...organizationScope(input.id),
        expectedStatus: "pending",
        expectedUploadAttemptedAt: null,
        status: "pending",
        uploadAttemptedAt: attemptedAt,
      })
      const repeatedAttempt = yield* repository.updateStorageObjectStatusEffect({
        ...organizationScope(input.id),
        expectedStatus: "pending",
        expectedUploadAttemptedAt: null,
        status: "pending",
        uploadAttemptedAt: attemptedAt,
      })
      const wrongSettlement = yield* repository.updateStorageObjectStatusEffect({
        ...organizationScope(input.id),
        expectedStatus: "pending",
        expectedUploadSettledAt: attemptedAt,
        status: "pending",
        uploadSettledAt: settledAt,
      })
      const settled = yield* repository.updateStorageObjectStatusEffect({
        ...organizationScope(input.id),
        expectedStatus: "pending",
        expectedUploadAttemptedAt: attemptedAt,
        expectedUploadSettledAt: null,
        status: "pending",
        uploadSettledAt: settledAt,
      })
      const available = yield* repository.updateStorageObjectStatusEffect({
        ...organizationScope(input.id),
        availableAt: settledAt,
        expectedStatus: "pending",
        expectedUploadAttemptedAt: attemptedAt,
        expectedUploadSettledAt: settledAt,
        status: "available",
      })

      attemptedAt.setUTCFullYear(2030)
      settledAt.setUTCFullYear(2031)

      const stored = yield* repository.findStorageObjectByIdEffect(organizationScope(input.id))

      assert.strictEqual(wrongStatus, null)
      assert.strictEqual(repeatedAttempt, null)
      assert.strictEqual(wrongSettlement, null)
      assert.strictEqual(attempted?.status, "pending")
      assert.strictEqual(settled?.status, "pending")
      assert.strictEqual(available?.status, "available")
      assert.strictEqual(stored?.uploadAttemptedAt?.getUTCFullYear(), 2026)
      assert.strictEqual(stored?.uploadSettledAt?.getUTCFullYear(), 2026)
      assert.strictEqual(stored?.availableAt?.getUTCFullYear(), 2026)
    })
  )

  it.effect("returns typed repository failures for database uniqueness conflicts", () =>
    Effect.gen(function* () {
      const repository = createMemoryStorageObjectRepository()
      const input = buildCreateStorageObjectRecordInput({
        id: "obj_duplicate",
        objectKey: "orgs/org_storage_test/documents/obj_duplicate/source.txt",
        provider: "vercel_blob",
      })

      yield* repository.createStorageObjectEffect(input)

      const duplicateIdError = yield* Effect.flip(repository.createStorageObjectEffect(input))
      const duplicateKeyError = yield* Effect.flip(
        repository.createStorageObjectEffect({
          ...input,
          id: "obj_duplicate_key",
        })
      )

      assert.instanceOf(duplicateIdError, StorageObjectRepositoryError)
      assert.strictEqual(duplicateIdError.operation, "createStorageObject")
      assert.instanceOf(duplicateKeyError, StorageObjectRepositoryError)
      assert.strictEqual(duplicateKeyError.operation, "createStorageObject")
    })
  )
})

function organizationScope(storageObjectId: string) {
  return {
    organizationId: "org_storage_test",
    ownerId: "org_storage_test",
    ownerType: "organization" as const,
    storageObjectId,
  }
}
