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
        organizationId: primaryOrganization.id,
        ownerId: primaryOrganization.id,
        ownerType: "organization",
      })
      const found = yield* repository.findStorageObjectByIdEffect({
        organizationId: primaryOrganization.id,
        ownerId: primaryOrganization.id,
        ownerType: "organization",
        storageObjectId: primaryStorageObject.id,
      })
      const foundByOtherOwner = yield* repository.findStorageObjectByIdEffect({
        organizationId: otherOrganization.id,
        ownerId: otherOrganization.id,
        ownerType: "organization",
        storageObjectId: primaryStorageObject.id,
      })
      const availableAt = new Date("2026-05-20T00:00:00.000Z")
      const uploadAttemptedAt = new Date("2026-05-19T00:00:00.000Z")
      const uploadSettledAt = new Date("2026-05-19T00:01:00.000Z")
      const updated = yield* repository.updateStorageObjectStatusEffect({
        availableAt,
        checksumSha256: "checksum",
        deletedAt: null,
        expectedStatus: "pending",
        organizationId: primaryOrganization.id,
        ownerId: primaryOrganization.id,
        ownerType: "organization",
        status: "available",
        storageObjectId: primaryStorageObject.id,
        uploadAttemptedAt,
        uploadSettledAt,
      })
      const updatedByOtherOwner = yield* repository.updateStorageObjectStatusEffect({
        deletedAt: new Date("2026-05-21T00:00:00.000Z"),
        organizationId: otherOrganization.id,
        ownerId: otherOrganization.id,
        ownerType: "organization",
        status: "deleted",
        storageObjectId: primaryStorageObject.id,
      })
      const rejectedByExpectedStatus = yield* repository.updateStorageObjectStatusEffect({
        deletedAt: new Date("2026-05-21T00:00:00.000Z"),
        expectedStatus: "pending",
        organizationId: primaryOrganization.id,
        ownerId: primaryOrganization.id,
        ownerType: "organization",
        status: "deleted",
        storageObjectId: primaryStorageObject.id,
      })

      assert.strictEqual(created.id, primaryStorageObject.id)
      assert.strictEqual(found?.id, primaryStorageObject.id)
      assert.strictEqual(foundByOtherOwner, null)
      assert.deepStrictEqual(
        visibleObjects.map((storageObject) => storageObject.id),
        [primaryStorageObject.id]
      )
      assert.strictEqual(updated?.status, "available")
      assert.strictEqual(updated?.checksumSha256, "checksum")
      assert.deepStrictEqual(updated?.availableAt, availableAt)
      assert.deepStrictEqual(updated?.uploadAttemptedAt, uploadAttemptedAt)
      assert.deepStrictEqual(updated?.uploadSettledAt, uploadSettledAt)
      assert.strictEqual(updatedByOtherOwner, null)
      assert.strictEqual(rejectedByExpectedStatus, null)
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

  it.effect("atomically claims an upload attempt only once", () =>
    Effect.gen(function* () {
      const runId = crypto.randomUUID().slice(0, 8)
      const testOrganization = buildOrganization({
        id: `org_storage_claim_${runId}`,
        slug: `storage-claim-${runId}`,
      })
      const storageObjectInput = createStorageObjectInput(testOrganization.id, {
        id: `obj_storage_claim_${runId}`,
        objectKey: `orgs/${testOrganization.id}/uploads/obj_storage_claim_${runId}`,
      })
      const attemptTimes = [
        new Date("2026-05-19T00:00:00.000Z"),
        new Date("2026-05-19T00:00:01.000Z"),
      ]

      createdOrganizationIds.push(testOrganization.id)
      createdStorageObjectIds.push(storageObjectInput.id)

      yield* Effect.tryPromise(() => dbClient.db.insert(organization).values(testOrganization))
      yield* repository.createStorageObjectEffect(storageObjectInput)

      const claims = yield* Effect.all(
        attemptTimes.map((uploadAttemptedAt) =>
          repository.updateStorageObjectStatusEffect({
            expectedStatus: "pending",
            expectedUploadAttemptedAt: null,
            organizationId: testOrganization.id,
            ownerId: testOrganization.id,
            ownerType: "organization",
            status: "pending",
            storageObjectId: storageObjectInput.id,
            uploadAttemptedAt,
          })
        ),
        { concurrency: "unbounded" }
      )
      const successfulClaims = claims.filter((claim) => claim !== null)
      const claimedRecord = yield* repository.findStorageObjectByIdEffect({
        organizationId: testOrganization.id,
        ownerId: testOrganization.id,
        ownerType: "organization",
        storageObjectId: storageObjectInput.id,
      })

      assert.strictEqual(successfulClaims.length, 1)
      assert.strictEqual(claims.filter((claim) => claim === null).length, 1)
      assert.deepStrictEqual(
        claimedRecord?.uploadAttemptedAt,
        successfulClaims[0]?.uploadAttemptedAt
      )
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

  it.effect("enforces storage object database checks", () =>
    Effect.gen(function* () {
      const runId = crypto.randomUUID().slice(0, 8)
      const testOrganization = buildOrganization({
        id: `org_storage_checks_${runId}`,
        slug: `storage-checks-${runId}`,
      })
      const storageObjectId = `obj_storage_checks_${runId}`

      createdOrganizationIds.push(testOrganization.id)

      yield* Effect.tryPromise(() => dbClient.db.insert(organization).values(testOrganization))

      const unsupportedProviderError = yield* Effect.flip(
        Effect.tryPromise({
          try: () =>
            dbClient.pool.query(
              `
                insert into storage_object (
                  id,
                  owner_type,
                  owner_id,
                  organization_id,
                  provider,
                  bucket,
                  object_key,
                  content_type,
                  byte_size,
                  status,
                  visibility,
                  purpose
                )
                values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
              `,
              [
                storageObjectId,
                "organization",
                testOrganization.id,
                testOrganization.id,
                "unsupported_provider",
                "default",
                `orgs/${testOrganization.id}/exports/${storageObjectId}`,
                "text/csv",
                1024,
                "pending",
                "private",
                "export",
              ]
            ),
          catch: (cause) => cause,
        })
      )
      const nullOrganizationOwnerError = yield* Effect.flip(
        Effect.tryPromise({
          try: () =>
            dbClient.pool.query(
              `
                insert into storage_object (
                  id,
                  owner_type,
                  owner_id,
                  organization_id,
                  provider,
                  bucket,
                  object_key,
                  content_type,
                  byte_size,
                  status,
                  visibility,
                  purpose
                )
                values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
              `,
              [
                `obj_storage_null_org_${runId}`,
                "organization",
                testOrganization.id,
                null,
                "vercel_blob",
                "default",
                `orgs/${testOrganization.id}/exports/obj_storage_null_org_${runId}`,
                "text/csv",
                1024,
                "pending",
                "private",
                "export",
              ]
            ),
          catch: (cause) => cause,
        })
      )

      assert.include(getErrorMessage(unsupportedProviderError), "storage_object_provider_check")
      assert.include(
        getErrorMessage(nullOrganizationOwnerError),
        "storage_object_organization_owner_check"
      )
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

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
