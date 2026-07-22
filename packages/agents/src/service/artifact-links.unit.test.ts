import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AgentsArtifactLinkNotFoundError, AgentsArtifactLinkValidationError } from "../errors.js"
import { createAgentArtifactLinkValidator } from "./artifact-links.js"

const baseInput = {
  authorization: {
    actor: {
      organizationId: "org_1",
      type: "user" as const,
      userId: "user_1",
      workspaceId: "workspace_1",
    },
  },
  organizationId: "org_1",
  resourceId: "opaque_1",
  resourceType: "agent_summary",
  workspaceId: "workspace_1",
}

describe("agent artifact link validator", () => {
  it.effect("validates supported primary and optional links once through their owners", () =>
    Effect.gen(function* () {
      const reads: string[] = []
      const validator = createAgentArtifactLinkValidator({
        document: (input) => {
          reads.push(`${input.resourceType}:${input.resourceId}`)
          return Effect.succeed({ organizationId: input.organizationId })
        },
        exportArtifact: (input) => {
          reads.push(`${input.resourceType}:${input.resourceId}`)
          return Effect.succeed({
            organizationId: input.organizationId,
            workspaceId: input.workspaceId,
          })
        },
        storageObject: (input) => {
          reads.push(`${input.resourceType}:${input.resourceId}`)
          return Effect.succeed({ organizationId: input.organizationId })
        },
      })

      yield* validator.validateEffect({
        ...baseInput,
        documentId: "document_1",
        resourceId: "export_1",
        resourceType: "export_artifact",
        storageObjectId: "storage_1",
      })

      assert.deepStrictEqual(reads, [
        "export_artifact:export_1",
        "document:document_1",
        "storage_object:storage_1",
      ])
    })
  )

  it.effect("keeps descriptive primary types opaque", () =>
    Effect.gen(function* () {
      const validator = createAgentArtifactLinkValidator()

      yield* validator.validateEffect(baseInput)
    })
  )

  it.each([
    ["document", "document_1", "documentId"],
    ["storage_object", "storage_1", "storageObjectId"],
  ] as const)("validates the optional %s link independently", (_, resourceId, field) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const reads: string[] = []
        const validator = createAgentArtifactLinkValidator({
          document: (input) => {
            reads.push(`${input.resourceType}:${input.resourceId}`)
            return Effect.succeed({ organizationId: input.organizationId })
          },
          storageObject: (input) => {
            reads.push(`${input.resourceType}:${input.resourceId}`)
            return Effect.succeed({ organizationId: input.organizationId })
          },
        })

        yield* validator.validateEffect({
          ...baseInput,
          [field]: resourceId,
        })

        assert.deepStrictEqual(reads, [
          `${field === "documentId" ? "document" : "storage_object"}:${resourceId}`,
        ])
      })
    )
  )

  it.effect("hides missing, foreign, and sibling-workspace targets", () =>
    Effect.gen(function* () {
      const missing = createAgentArtifactLinkValidator({
        exportArtifact: () => Effect.succeed(null),
      })
      const foreign = createAgentArtifactLinkValidator({
        exportArtifact: () =>
          Effect.succeed({ organizationId: "org_other", workspaceId: "workspace_1" }),
      })
      const sibling = createAgentArtifactLinkValidator({
        exportArtifact: () =>
          Effect.succeed({ organizationId: "org_1", workspaceId: "workspace_other" }),
      })
      const input = {
        ...baseInput,
        resourceId: "export_1",
        resourceType: "export_artifact",
      }

      const missingError = yield* Effect.flip(missing.validateEffect(input))
      const foreignError = yield* Effect.flip(foreign.validateEffect(input))
      const siblingError = yield* Effect.flip(sibling.validateEffect(input))

      assert.instanceOf(missingError, AgentsArtifactLinkNotFoundError)
      assert.instanceOf(foreignError, AgentsArtifactLinkNotFoundError)
      assert.instanceOf(siblingError, AgentsArtifactLinkNotFoundError)
      assert.strictEqual(missingError.message, foreignError.message)
      assert.strictEqual(foreignError.message, siblingError.message)
    })
  )

  it.effect("fails closed for missing readers and wraps owner failures", () =>
    Effect.gen(function* () {
      const unconfigured = createAgentArtifactLinkValidator()
      const failing = createAgentArtifactLinkValidator({
        document: () => Effect.fail(new Error("owner unavailable")),
      })
      const input = {
        ...baseInput,
        resourceId: "document_1",
        resourceType: "document",
      }

      const unconfiguredError = yield* Effect.flip(unconfigured.validateEffect(input))
      const failingError = yield* Effect.flip(failing.validateEffect(input))

      assert.instanceOf(unconfiguredError, AgentsArtifactLinkValidationError)
      assert.instanceOf(failingError, AgentsArtifactLinkValidationError)
    })
  )
})
