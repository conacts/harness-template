import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createResolvedExample } from "./index.js"

describe("resolved examples", () => {
  it.effect("creates a deterministic resolved example with empty graph defaults", () =>
    Effect.sync(() => {
      const createdAt = new Date("2026-01-01T00:00:00.000Z")
      const resolvedExample = createResolvedExample({
        createdAt,
        graph: {
          agentRunIds: [],
          chatIds: [],
          documentIds: [],
          evidenceClaimIds: [],
          exportArtifactIds: [],
          organizationId: "org_example",
          resources: [],
          storageObjectIds: [],
          userIds: [],
          workspaceId: "workspace_example",
        },
        id: "resolved_example_1",
        name: "artifact-workflow",
      })

      assert.strictEqual(resolvedExample.contractVersion, 1)
      assert.strictEqual(resolvedExample.kind, "resolved_example")
      assert.strictEqual(resolvedExample.id, "resolved_example_1")
      assert.strictEqual(resolvedExample.name, "artifact-workflow")
      assert.strictEqual(resolvedExample.createdAt, createdAt)
      assert.strictEqual(resolvedExample.graph.primaryResourceKey, null)
      assert.deepStrictEqual(resolvedExample.graph.userIds, [])
      assert.deepStrictEqual(resolvedExample.graph.documentIds, [])
      assert.deepStrictEqual(resolvedExample.graph.resourceKeys, [])
      assert.deepStrictEqual(resolvedExample.graph.resources, [])
      assert.deepStrictEqual(resolvedExample.metadata.cleanupHints, [])
      assert.deepStrictEqual(resolvedExample.metadata.values, {})
    })
  )

  it.effect("keeps cleanup hints in metadata beside arbitrary metadata values", () =>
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
        graph: {
          agentRunIds: [],
          chatIds: [],
          documentIds: ["doc_example"],
          evidenceClaimIds: ["eclaim_example"],
          exportArtifactIds: ["export_example"],
          organizationId: "org_example",
          resources: [
            {
              label: "Security Policy",
              ownerPackage: "@repo/documents",
              resourceId: "doc_example",
              resourceType: "document",
            },
            {
              lifecycle: "referenced",
              ownerPackage: "@repo/evidence",
              resourceId: "doc_example",
              resourceType: "document",
            },
          ],
          storageObjectIds: ["obj_example"],
          userIds: ["user_example", "user_example"],
          workspaceId: "workspace_example",
        },
        id: "resolved_example_2",
        metadataValues: {
          profile: "security-questionnaire",
        },
        name: "artifact-workflow",
      })

      assert.deepStrictEqual(resolvedExample.graph.userIds, ["user_example"])
      assert.deepStrictEqual(resolvedExample.graph.documentIds, ["doc_example"])
      assert.deepStrictEqual(resolvedExample.graph.evidenceClaimIds, ["eclaim_example"])
      assert.deepStrictEqual(resolvedExample.graph.exportArtifactIds, ["export_example"])
      assert.deepStrictEqual(resolvedExample.graph.storageObjectIds, ["obj_example"])
      assert.deepStrictEqual(resolvedExample.graph.resourceKeys, ["document:doc_example"])
      assert.strictEqual(resolvedExample.graph.primaryResourceKey, "document:doc_example")
      assert.strictEqual(resolvedExample.graph.resources[0]?.lifecycle, "created")
      assert.strictEqual(resolvedExample.graph.resources[0]?.label, "Security Policy")
      assert.strictEqual(resolvedExample.graph.resources[0]?.ownerPackage, "@repo/documents")
      assert.strictEqual(
        resolvedExample.metadata.cleanupHints[0]?.resourceKey,
        "workspace:workspace_example"
      )
      assert.strictEqual(resolvedExample.metadata.cleanupHints[0]?.operation, "delete")
      assert.strictEqual(resolvedExample.metadata.cleanupHints[0]?.reason, null)
      assert.deepStrictEqual(resolvedExample.metadata.values, {
        profile: "security-questionnaire",
      })
    })
  )

  it.effect("normalizes graph and cleanup ordering for deterministic consumers", () =>
    Effect.sync(() => {
      const resolvedExample = createResolvedExample({
        cleanupHints: [
          {
            operation: "delete",
            order: 20,
            resourceId: "b",
            resourceType: "document",
          },
          {
            operation: "delete",
            order: 10,
            resourceId: "a",
            resourceType: "document",
          },
          {
            operation: "delete",
            order: 10,
            resourceId: "a",
            resourceType: "document",
          },
        ],
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        graph: {
          agentRunIds: [],
          chatIds: [],
          documentIds: ["b", "a", "a"],
          evidenceClaimIds: [],
          exportArtifactIds: [],
          organizationId: "org_example",
          primaryResourceKey: "missing:resource",
          resources: [
            {
              resourceId: "b",
              resourceType: "document",
            },
            {
              label: "A",
              resourceId: "a",
              resourceType: "document",
            },
            {
              label: "A duplicate",
              resourceId: "a",
              resourceType: "document",
            },
          ],
          storageObjectIds: [],
          userIds: [],
          workspaceId: "workspace_example",
        },
        id: "resolved_example_3",
        name: "artifact-workflow",
      })

      assert.deepStrictEqual(resolvedExample.graph.documentIds, ["a", "b"])
      assert.deepStrictEqual(resolvedExample.graph.resourceKeys, ["document:a", "document:b"])
      assert.strictEqual(resolvedExample.graph.primaryResourceKey, "document:a")
      assert.deepStrictEqual(
        resolvedExample.metadata.cleanupHints.map((hint) => hint.resourceKey),
        ["document:a", "document:b"]
      )
    })
  )
})
