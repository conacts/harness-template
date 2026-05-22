import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { StorageObjectInputError, StorageObjectNotFoundError } from "./errors.js"
import type {
  CreateStorageObjectRecordInput,
  StorageObjectRecord,
  StorageObjectRepository,
  UpdateStorageObjectStatusInput,
} from "./repository.js"
import { createStorageService } from "./service.js"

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
        updatedAt: stableDate,
        visibility: "organization",
      })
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

function createIdSequence(ids: string[]): () => string {
  let index = 0

  return () => {
    const id = ids[index]

    if (!id) {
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

        const updated = updateStorageObjectRecord(record, input)

        records.set(record.id, updated)

        return updated
      }),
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
    updatedAt: stableDate,
  }
}
