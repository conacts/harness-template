import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createMemoryExportsRepository } from "./index.js"

describe("memory exports repository ordering", () => {
  it.effect("mirrors the complete Drizzle artifact and cleanup tuples", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository()
      const timestamp = new Date("2026-07-28T00:00:00.000Z")

      for (const id of ["export_tie_b", "export_tie_c", "export_tie_a"]) {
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
      for (const id of ["cleanup_tie_b", "cleanup_tie_c", "cleanup_tie_a"]) {
        yield* repository.createExportStorageCleanupRequestEffect({
          createdAt: timestamp,
          exportArtifactId: "export_tie_a",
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
        ["export_tie_c", "export_tie_b", "export_tie_a"]
      )
      assert.deepStrictEqual(
        cleanupRequests.map((record) => record.id),
        ["cleanup_tie_a", "cleanup_tie_b", "cleanup_tie_c"]
      )
    })
  )
})
