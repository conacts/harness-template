import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createExampleScenarioManifest } from "./index.js"

describe("example scenario manifests", () => {
  it.effect("creates a deterministic manifest with empty collection defaults", () =>
    Effect.sync(() => {
      const createdAt = new Date("2026-01-01T00:00:00.000Z")
      const manifest = createExampleScenarioManifest({
        createdAt,
        id: "demo_manifest_1",
        name: "artifact-workflow",
        organizationId: "org_demo",
        workspaceId: "workspace_demo",
      })

      assert.strictEqual(manifest.id, "demo_manifest_1")
      assert.strictEqual(manifest.name, "artifact-workflow")
      assert.strictEqual(manifest.createdAt, createdAt)
      assert.deepStrictEqual(manifest.userIds, [])
      assert.deepStrictEqual(manifest.documentIds, [])
      assert.deepStrictEqual(manifest.resources, [])
      assert.deepStrictEqual(manifest.cleanupHints, [])
      assert.deepStrictEqual(manifest.metadataJson, {})
    })
  )

  it.effect("preserves created resource ids, cleanup hints, and metadata", () =>
    Effect.sync(() => {
      const manifest = createExampleScenarioManifest({
        cleanupHints: [
          {
            operation: "delete",
            order: 10,
            resourceId: "workspace_demo",
            resourceType: "workspace",
          },
        ],
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        documentIds: ["doc_demo"],
        evidenceClaimIds: ["eclaim_demo"],
        exportArtifactIds: ["export_demo"],
        id: "demo_manifest_2",
        metadataJson: {
          profile: "security-questionnaire",
        },
        name: "artifact-workflow",
        organizationId: "org_demo",
        resources: [
          {
            label: "Security Policy",
            resourceId: "doc_demo",
            resourceType: "document",
          },
        ],
        storageObjectIds: ["obj_demo"],
        userIds: ["user_demo"],
        workspaceId: "workspace_demo",
      })

      assert.deepStrictEqual(manifest.userIds, ["user_demo"])
      assert.deepStrictEqual(manifest.documentIds, ["doc_demo"])
      assert.deepStrictEqual(manifest.evidenceClaimIds, ["eclaim_demo"])
      assert.deepStrictEqual(manifest.exportArtifactIds, ["export_demo"])
      assert.deepStrictEqual(manifest.storageObjectIds, ["obj_demo"])
      assert.strictEqual(manifest.resources[0]?.label, "Security Policy")
      assert.strictEqual(manifest.cleanupHints[0]?.operation, "delete")
      assert.deepStrictEqual(manifest.metadataJson, {
        profile: "security-questionnaire",
      })
    })
  )
})
