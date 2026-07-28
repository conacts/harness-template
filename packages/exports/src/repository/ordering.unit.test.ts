import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createMemoryExportsRepository } from "./index.js"

describe("memory exports repository ordering", () => {
  it.effect("mirrors the complete Drizzle artifact and cleanup tuples", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository()
      const timestamp = new Date("2026-07-28T00:00:00.000Z")

      const orderSuffixes = ["x_a", "x😀", "x-a", "x\uE000", "xé"]

      for (const id of orderSuffixes.map((suffix) => `export_tie_${suffix}`)) {
        yield* repository.createExportArtifactEffect({
          createdAt: timestamp,
          fileName: `${id}.json`,
          format: "json",
          id,
          mimeType: "application/json",
          organizationId: "org_1",
          sourceResourceId: "claim_1",
          sourceResourceType: "evidence.claim",
          title: id,
          updatedAt: timestamp,
        })
      }
      for (const id of orderSuffixes.map((suffix) => `cleanup_tie_${suffix}`)) {
        yield* repository.createExportStorageCleanupRequestEffect({
          createdAt: timestamp,
          exportArtifactId: "export_tie_x_a",
          id,
          idempotencyKey: id,
          organizationId: "org_1",
          reason: "completion_failed",
          storageObjectId: `storage_${id}`,
          updatedAt: timestamp,
        })
      }

      const artifacts = yield* repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const cleanupRequests = yield* repository.listReadyExportStorageCleanupRequestsEffect({
        now: timestamp,
      })

      assert.deepStrictEqual(
        artifacts.map((record) => record.id),
        [
          "export_tie_x😀",
          "export_tie_x\uE000",
          "export_tie_xé",
          "export_tie_x_a",
          "export_tie_x-a",
        ]
      )
      assert.deepStrictEqual(
        cleanupRequests.map((record) => record.id),
        [
          "cleanup_tie_x-a",
          "cleanup_tie_x_a",
          "cleanup_tie_xé",
          "cleanup_tie_x\uE000",
          "cleanup_tie_x😀",
        ]
      )
    })
  )
})
