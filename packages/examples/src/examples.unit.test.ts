import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createExampleEffect,
  createReferenceOrganizationExampleEffect,
  defaultExampleName,
  examplePackageStatus,
  exampleDefinitions,
  exampleNames,
  getExampleDefinition,
  isExampleName,
  type ExampleName,
} from "./index.js"
import * as examplesPublicSurface from "./index.js"
import { ExampleInputError, ExampleNotFoundError } from "./errors.js"

describe("@repo/examples shell", () => {
  it.effect("declares incubating package status and example vocabulary", () =>
    Effect.sync(() => {
      assert.strictEqual(examplePackageStatus, "incubating")
      assert.deepStrictEqual(exampleNames, ["artifact-workflow", "reference-organization"])
      assert.deepStrictEqual(
        exampleDefinitions.map((exampleDefinition) => exampleDefinition.name),
        [...exampleNames]
      )
      assert.strictEqual(defaultExampleName, "artifact-workflow")
      assert.isTrue(exampleNames.includes(defaultExampleName))
      assert.isTrue(isExampleName("artifact-workflow"))
      assert.isTrue(isExampleName("reference-organization"))
      assert.isFalse(isExampleName("unknown"))
    })
  )

  it.effect("resolves only implemented example definitions", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(getExampleDefinition("artifact-workflow"), {
        description:
          "Organization, workspace, parsed document, supported evidence claim, export artifact, and optional chat/agent trail.",
        name: "artifact-workflow" satisfies ExampleName,
        title: "Artifact Workflow",
      })
      assert.strictEqual(getExampleDefinition("billing-pilot"), null)
      assert.deepStrictEqual(getExampleDefinition("reference-organization"), {
        description:
          "Browser-ready local organization with owner, admin, member, outsider, and one workspace.",
        name: "reference-organization" satisfies ExampleName,
        title: "Reference Organization",
      })
    })
  )

  it.effect("keeps artifact workflow graph helpers behind the public seam", () =>
    Effect.sync(() => {
      assert.isTrue(hasExport("createArtifactWorkflowExampleEffect"))
      assert.isFalse(hasExport("artifactWorkflowExampleDefinition"))
      assert.isFalse(hasExport("createArtifactWorkflowGraph"))
      assert.isFalse(hasExport("createArtifactWorkflowCleanupHints"))
      assert.isFalse(hasExport("createMaterializedArtifactWorkflowGraph"))
      assert.isFalse(hasExport("createMaterializedArtifactWorkflowCleanupHints"))
    })
  )

  it.effect("creates the selected default example", () =>
    Effect.gen(function* () {
      const example = yield* createExampleEffect()

      assert.strictEqual(example.resolvedExample.name, defaultExampleName)
      assert.isTrue("organization" in example)
      if (!("organization" in example)) {
        return
      }
      assert.strictEqual(example.resolvedExample.graph.organizationId, example.organization.id)
    })
  )

  it.effect("fails typed when a consumer selects an unknown example", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createExampleEffect({
          name: "billing-pilot",
        })
      )

      assert.instanceOf(error, ExampleNotFoundError)
      assert.strictEqual(error.exampleName, "billing-pilot")
    })
  )

  it.effect("rejects reference scopes that cannot produce canonical workspace slugs", () =>
    Effect.gen(function* () {
      for (const scopeId of ["demo-", "demo--1"]) {
        const error = yield* Effect.flip(createReferenceOrganizationExampleEffect({ scopeId }))

        assert.instanceOf(error, ExampleInputError)
        assert.strictEqual(error.field, "scopeId")
      }
    })
  )

  it.effect("reports invalid reference scopes through the catalog error channel", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createExampleEffect({
          name: "reference-organization",
          referenceOrganization: { scopeId: "INVALID" },
        })
      )

      assert.instanceOf(error, ExampleInputError)
      assert.strictEqual(error.field, "scopeId")
    })
  )

  it.effect("includes the reference role memberships in the public graph", () =>
    Effect.gen(function* () {
      const example = yield* createReferenceOrganizationExampleEffect({ scopeId: "role-graph" })
      const memberships = example.resolvedExample.graph.resources.filter(
        (resource) => resource.resourceType === "member"
      )

      assert.deepStrictEqual(
        memberships.map(({ label, resourceId }) => ({ label, resourceId })),
        [
          {
            label: "Reference Admin (admin)",
            resourceId: "member_reference_role-graph_admin",
          },
          {
            label: "Reference Member (member)",
            resourceId: "member_reference_role-graph_member",
          },
          {
            label: "Reference Owner (owner)",
            resourceId: "member_reference_role-graph_owner",
          },
        ]
      )
      assert.deepStrictEqual(
        memberships.map((membership) => membership.ownerPackage),
        ["@repo/auth", "@repo/auth", "@repo/auth"]
      )
      assert.deepStrictEqual(
        example.resolvedExample.metadata.cleanupHints
          .filter((hint) => hint.resourceType === "member")
          .map(({ operation, resourceKey }) => ({ operation, resourceKey }))
          .sort((left, right) => left.resourceKey.localeCompare(right.resourceKey)),
        [
          {
            operation: "delete",
            resourceKey: "member:member_reference_role-graph_admin",
          },
          {
            operation: "delete",
            resourceKey: "member:member_reference_role-graph_member",
          },
          {
            operation: "delete",
            resourceKey: "member:member_reference_role-graph_owner",
          },
        ]
      )
    })
  )
})

function hasExport(exportName: string): boolean {
  return Object.hasOwn(examplesPublicSurface, exportName)
}
