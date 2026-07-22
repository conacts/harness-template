import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { buildStorageObjectRecord } from "./testing/factories/storage.js"
import { parseStorageRepairCommandInput, runStorageRepairCommandEffect } from "./repair-command.js"

describe("storage repair command", () => {
  it("parses an organization-scoped repair without duplicating owner input", () => {
    const input = parseStorageRepairCommandInput([
      "--owner-type",
      "organization",
      "--organization-id",
      "org_1",
      "--storage-object-id",
      "obj_1",
    ])

    assert.deepStrictEqual(input, {
      owner: {
        organizationId: "org_1",
        type: "organization",
      },
      storageObjectId: "obj_1",
    })
  })

  it("rejects inconsistent organization ownership", () => {
    assert.throws(
      () =>
        parseStorageRepairCommandInput([
          "--owner-type",
          "organization",
          "--owner-id",
          "org_1",
          "--organization-id",
          "org_2",
          "--storage-object-id",
          "obj_1",
        ]),
      /must match/
    )
  })

  it.effect("emits bounded repair evidence without provider coordinates", () =>
    Effect.gen(function* () {
      const storageObject = buildStorageObjectRecord({
        deletedAt: new Date("2026-07-22T10:00:00.000Z"),
        id: "obj_1",
        objectKey: "orgs/org_1/documents/obj_1/secret.txt",
        status: "deleted",
        uploadAttemptedAt: new Date("2026-07-22T09:00:00.000Z"),
      })
      const report = yield* runStorageRepairCommandEffect(
        {
          repairStorageObjectEffect: () =>
            Effect.succeed({
              disposition: "deleted_possible_bytes",
              providerDeleteAttempted: true,
              storageObject,
            }),
        },
        {
          owner: {
            organizationId: "org_storage_test",
            type: "organization",
          },
          storageObjectId: "obj_1",
        }
      )

      assert.deepStrictEqual(report.data, {
        deletedAt: "2026-07-22T10:00:00.000Z",
        disposition: "deleted_possible_bytes",
        providerDeleteAttempted: true,
        status: "deleted",
        storageObjectId: "obj_1",
        uploadAttemptedAt: "2026-07-22T09:00:00.000Z",
      })
      assert.strictEqual(JSON.stringify(report).includes("secret.txt"), false)
    })
  )
})
