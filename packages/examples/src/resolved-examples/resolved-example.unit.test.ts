import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createResolvedExample } from "./index.js"

describe("resolved examples", () => {
  it.effect("creates a deterministic resolved example with empty collection defaults", () =>
    Effect.sync(() => {
      const createdAt = new Date("2026-01-01T00:00:00.000Z")
      const resolvedExample = createResolvedExample({
        createdAt,
        id: "resolved_example_1",
        name: "artifact-workflow",
        organizationId: "org_example",
        workspaceId: "workspace_example",
      })

      assert.strictEqual(resolvedExample.id, "resolved_example_1")
      assert.strictEqual(resolvedExample.name, "artifact-workflow")
      assert.strictEqual(resolvedExample.createdAt, createdAt)
      assert.deepStrictEqual(resolvedExample.userIds, [])
      assert.deepStrictEqual(resolvedExample.documentIds, [])
      assert.deepStrictEqual(resolvedExample.resources, [])
      assert.deepStrictEqual(resolvedExample.cleanupHints, [])
      assert.deepStrictEqual(resolvedExample.metadataJson, {})
    })
  )

  it.effect("preserves created resource ids, cleanup hints, and metadata", () =>
    Effect.sync(() => {
      const resolvedExample = createResolvedExample({
        cleanupHints: [
          {
            operation: "delete",
            order: 10,
            resourceId: "workspace_example",
            resourceType: "workspace",
          },
        ],
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        documentIds: ["doc_example"],
        evidenceClaimIds: ["eclaim_example"],
        exportArtifactIds: ["export_example"],
        id: "resolved_example_2",
        metadataJson: {
          profile: "security-questionnaire",
        },
        name: "artifact-workflow",
        organizationId: "org_example",
        resources: [
          {
            label: "Security Policy",
            resourceId: "doc_example",
            resourceType: "document",
          },
        ],
        storageObjectIds: ["obj_example"],
        userIds: ["user_example"],
        workspaceId: "workspace_example",
      })

      assert.deepStrictEqual(resolvedExample.userIds, ["user_example"])
      assert.deepStrictEqual(resolvedExample.documentIds, ["doc_example"])
      assert.deepStrictEqual(resolvedExample.evidenceClaimIds, ["eclaim_example"])
      assert.deepStrictEqual(resolvedExample.exportArtifactIds, ["export_example"])
      assert.deepStrictEqual(resolvedExample.storageObjectIds, ["obj_example"])
      assert.strictEqual(resolvedExample.resources[0]?.label, "Security Policy")
      assert.strictEqual(resolvedExample.cleanupHints[0]?.operation, "delete")
      assert.deepStrictEqual(resolvedExample.metadataJson, {
        profile: "security-questionnaire",
      })
    })
  )
})
