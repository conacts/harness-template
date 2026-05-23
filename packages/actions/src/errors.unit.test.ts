import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  ActionCoverageError,
  ActionDefinitionError,
  ActionNotFoundError,
  ActionRegistryError,
  actionsPackageStatus,
} from "./index.js"

describe("@repo/actions shell", () => {
  it.effect("declares its package status", () =>
    Effect.sync(() => {
      assert.strictEqual(actionsPackageStatus, "durable-primitive")
    })
  )

  it.effect("exposes Effect-compatible typed errors", () =>
    Effect.sync(() => {
      const definitionError = new ActionDefinitionError({
        actionId: "documents.parse",
        reason: "missing journey coverage",
      })
      const registryError = new ActionRegistryError({
        cause: new Error("duplicate"),
        operation: "registerAction",
      })
      const coverageError = new ActionCoverageError({
        actionId: "documents.parse",
        reason: "api operation reference is not present in the coverage catalog",
        reference: "parseDocumentVersion",
        referenceType: "api operation",
      })
      const notFoundError = new ActionNotFoundError({
        actionId: "documents.parse",
      })

      assert.strictEqual(definitionError._tag, "ActionDefinitionError")
      assert.strictEqual(definitionError.actionId, "documents.parse")
      assert.strictEqual(definitionError.reason, "missing journey coverage")
      assert.strictEqual(registryError._tag, "ActionRegistryError")
      assert.strictEqual(registryError.operation, "registerAction")
      assert.strictEqual(coverageError._tag, "ActionCoverageError")
      assert.strictEqual(coverageError.reference, "parseDocumentVersion")
      assert.strictEqual(coverageError.referenceType, "api operation")
      assert.strictEqual(notFoundError._tag, "ActionNotFoundError")
      assert.strictEqual(notFoundError.actionId, "documents.parse")
    })
  )
})
