import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createExampleEffect,
  createReferenceOrganizationExampleEffect,
  createResolvedExample,
  defaultExampleName,
  examplePackageStatus,
  exampleDefinitions,
  exampleNames,
  getExampleDefinition,
  isExampleName,
  type ExampleName,
  type ResolvedExample,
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
      const exactDefaultName: "artifact-workflow" = defaultExampleName
      void exactDefaultName
      for (const exampleName of exampleNames) {
        const exactExampleName: "artifact-workflow" | "reference-organization" = exampleName
        void exactExampleName
      }
      assert.isTrue(exampleNames.includes(defaultExampleName))
      assert.isTrue(isExampleName("artifact-workflow"))
      assert.isTrue(isExampleName("reference-organization"))
      assert.isFalse(isExampleName("unknown"))
    })
  )

  it.effect("keeps custom resolved graphs open without making them selectable", () =>
    Effect.sync(() => {
      const customResolvedExample = createResolvedExample({
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        graph: {
          agentRunIds: [],
          chatIds: [],
          documentIds: [],
          evidenceClaimIds: [],
          exportArtifactIds: [],
          organizationId: "org_billing_pilot",
          resources: [],
          storageObjectIds: [],
          userIds: [],
          workspaceId: "workspace_billing_pilot",
        },
        id: "resolved_example_billing_pilot",
        name: "billing-pilot",
      })
      const exactResolvedExample: ResolvedExample<"billing-pilot"> = customResolvedExample
      const exactCustomName: "billing-pilot" = customResolvedExample.name
      // @ts-expect-error Custom resolved names are not members of the executable catalog.
      const selectableName: ExampleName = customResolvedExample.name

      void exactResolvedExample
      void exactCustomName
      void selectableName
      assert.isFalse(isExampleName(customResolvedExample.name))
      assert.strictEqual(getExampleDefinition(customResolvedExample.name), null)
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

  it.effect("models reference roles without inventing Better Auth membership IDs", () =>
    Effect.gen(function* () {
      const example = yield* createReferenceOrganizationExampleEffect({ scopeId: "role-graph" })

      assert.deepStrictEqual(example.roleAssignments, [
        {
          organizationId: example.identity.organization.id,
          role: "owner",
          userId: example.identity.owner.id,
        },
        {
          organizationId: example.identity.organization.id,
          role: "admin",
          userId: example.identity.admin.id,
        },
        {
          organizationId: example.identity.organization.id,
          role: "member",
          userId: example.identity.member.id,
        },
      ])
      assert.deepStrictEqual(example.resolvedExample.metadata.values.roleAssignments, [
        ...example.roleAssignments,
      ])
      assert.isFalse(
        example.resolvedExample.graph.resources.some(
          (resource) => resource.resourceType === "member"
        )
      )
      assert.isFalse(
        example.resolvedExample.metadata.cleanupHints.some((hint) => hint.resourceType === "member")
      )
    })
  )
})

function hasExport(exportName: string): boolean {
  return Object.hasOwn(examplesPublicSurface, exportName)
}
