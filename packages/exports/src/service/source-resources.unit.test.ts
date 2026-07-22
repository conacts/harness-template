import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  ExportSourceResourceNotFoundError,
  ExportSourceResourceValidationError,
} from "../errors.js"
import { createExportSourceResourceValidator } from "./source-resources.js"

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
  sourceResource: {
    id: "eclaim_1",
    type: "evidence_claim",
  },
  workspaceId: "workspace_1",
}

describe("export source resource validator", () => {
  it.effect("dispatches every supported type through its owner", () =>
    Effect.gen(function* () {
      const reads: string[] = []
      const reader = (input: { readonly resourceId: string; readonly resourceType: string }) => {
        reads.push(`${input.resourceType}:${input.resourceId}`)
        return Effect.succeed({ organizationId: "org_1", workspaceId: "workspace_1" })
      }
      const validator = createExportSourceResourceValidator({
        agentArtifact: reader,
        agentRun: reader,
        document: (input) => {
          reads.push(`${input.resourceType}:${input.resourceId}`)
          return Effect.succeed({ organizationId: "org_1" })
        },
        evidenceClaim: reader,
      })

      for (const type of ["evidence_claim", "document", "agent_run", "agent_artifact"] as const) {
        yield* validator.validateEffect({
          ...baseInput,
          sourceResource: { id: `${type}_1`, type },
        })
      }

      assert.deepStrictEqual(reads, [
        "evidence_claim:evidence_claim_1",
        "document:document_1",
        "agent_run:agent_run_1",
        "agent_artifact:agent_artifact_1",
      ])
    })
  )

  it.effect("keeps descriptive source types opaque", () =>
    Effect.gen(function* () {
      yield* createExportSourceResourceValidator().validateEffect({
        ...baseInput,
        sourceResource: { id: "lineage_1", type: "product_summary" },
      })
    })
  )

  it.effect("hides missing, foreign, and sibling-workspace targets", () =>
    Effect.gen(function* () {
      const missing = createExportSourceResourceValidator({
        evidenceClaim: () => Effect.succeed(null),
      })
      const foreign = createExportSourceResourceValidator({
        evidenceClaim: () =>
          Effect.succeed({ organizationId: "org_other", workspaceId: "workspace_1" }),
      })
      const sibling = createExportSourceResourceValidator({
        evidenceClaim: () =>
          Effect.succeed({ organizationId: "org_1", workspaceId: "workspace_other" }),
      })

      const missingError = yield* Effect.flip(missing.validateEffect(baseInput))
      const foreignError = yield* Effect.flip(foreign.validateEffect(baseInput))
      const siblingError = yield* Effect.flip(sibling.validateEffect(baseInput))

      assert.instanceOf(missingError, ExportSourceResourceNotFoundError)
      assert.instanceOf(foreignError, ExportSourceResourceNotFoundError)
      assert.instanceOf(siblingError, ExportSourceResourceNotFoundError)
      assert.strictEqual(missingError.message, foreignError.message)
      assert.strictEqual(foreignError.message, siblingError.message)
    })
  )

  it.effect("fails closed for missing readers and wraps owner failures", () =>
    Effect.gen(function* () {
      const unconfigured = createExportSourceResourceValidator()
      const failing = createExportSourceResourceValidator({
        evidenceClaim: () => Effect.fail(new Error("owner unavailable")),
      })

      const unconfiguredError = yield* Effect.flip(unconfigured.validateEffect(baseInput))
      const failingError = yield* Effect.flip(failing.validateEffect(baseInput))

      assert.instanceOf(unconfiguredError, ExportSourceResourceValidationError)
      assert.instanceOf(failingError, ExportSourceResourceValidationError)
    })
  )
})
