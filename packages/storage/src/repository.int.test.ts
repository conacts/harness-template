import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { organization } from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { assert, beforeAll, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createDrizzleStorageObjectRepository,
  type CreateStorageObjectRecordInput,
  type StorageObjectRepository,
} from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: StorageObjectRepository

const createdOrganizationIds: string[] = []
const createdStorageObjectIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleStorageObjectRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

describe("Drizzle storage object repository", () => {
  it.effect("persists and lists storage object metadata by owner", () =>
    Effect.gen(function* () {
      const runId = crypto.randomUUID().slice(0, 8)
      const primaryOrganization = buildOrganization({
        id: `org_storage_repo_${runId}_primary`,
        slug: `storage-repo-${runId}-primary`,
      })
      const otherOrganization = buildOrganization({
        id: `org_storage_repo_${runId}_other`,
        slug: `storage-repo-${runId}-other`,
      })

      createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

      yield* Effect.tryPromise(() =>
        dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
      )

      const primaryStorageObject = createStorageObjectInput(primaryOrganization.id, {
        id: `obj_storage_repo_${runId}_primary`,
        objectKey: `orgs/${primaryOrganization.id}/exports/obj_storage_repo_${runId}_primary`,
      })
      const otherStorageObject = createStorageObjectInput(otherOrganization.id, {
        id: `obj_storage_repo_${runId}_other`,
        objectKey: `orgs/${otherOrganization.id}/exports/obj_storage_repo_${runId}_other`,
      })

      createdStorageObjectIds.push(primaryStorageObject.id, otherStorageObject.id)

      const created = yield* repository.createStorageObjectEffect(primaryStorageObject)

      yield* repository.createStorageObjectEffect(otherStorageObject)

      const visibleObjects = yield* repository.listStorageObjectsEffect({
        ownerId: primaryOrganization.id,
        ownerType: "organization",
      })
      const found = yield* repository.findStorageObjectByIdEffect(primaryStorageObject.id)
      const availableAt = new Date("2026-05-20T00:00:00.000Z")
      const updated = yield* repository.updateStorageObjectStatusEffect({
        availableAt,
        checksumSha256: "checksum",
        deletedAt: null,
        status: "available",
        storageObjectId: primaryStorageObject.id,
      })

      assert.strictEqual(created.id, primaryStorageObject.id)
      assert.strictEqual(found?.id, primaryStorageObject.id)
      assert.deepStrictEqual(
        visibleObjects.map((storageObject) => storageObject.id),
        [primaryStorageObject.id]
      )
      assert.strictEqual(updated?.status, "available")
      assert.strictEqual(updated?.checksumSha256, "checksum")
      assert.deepStrictEqual(updated?.availableAt, availableAt)
    }).pipe(
      Effect.ensuring(
        Effect.promise(async () => {
          await cleanupTestDatabaseResources(dbClient.pool, {
            organizationIds: createdOrganizationIds,
            storageObjectIds: createdStorageObjectIds,
          })

          createdOrganizationIds.length = 0
          createdStorageObjectIds.length = 0
        })
      )
    )
  )
})

function createStorageObjectInput(
  organizationId: string,
  overrides: Omit<
    Partial<CreateStorageObjectRecordInput>,
    "organizationId" | "ownerId" | "ownerType"
  > = {}
): CreateStorageObjectRecordInput {
  const fallbackId = crypto.randomUUID().slice(0, 8)
  const id = overrides.id ?? `obj_storage_repo_${fallbackId}`

  return {
    byteSize: 1024,
    contentType: "text/csv",
    id,
    objectKey: `orgs/${organizationId}/exports/${id}`,
    organizationId,
    ownerId: organizationId,
    ownerType: "organization",
    purpose: "export",
    ...overrides,
  }
}
