import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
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
      const notFoundError = new ActionNotFoundError({
        actionId: "documents.parse",
      })

      assert.strictEqual(definitionError._tag, "ActionDefinitionError")
      assert.strictEqual(definitionError.actionId, "documents.parse")
      assert.strictEqual(definitionError.reason, "missing journey coverage")
      assert.strictEqual(registryError._tag, "ActionRegistryError")
      assert.strictEqual(registryError.operation, "registerAction")
      assert.strictEqual(notFoundError._tag, "ActionNotFoundError")
      assert.strictEqual(notFoundError.actionId, "documents.parse")
    })
  )
})
