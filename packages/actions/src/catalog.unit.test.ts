import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { normalizeActionCoverageCatalog } from "./catalog.js"

describe("action coverage catalog helpers", () => {
  it.effect("normalizes catalog references without inventing omitted catalogs", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(
        normalizeActionCoverageCatalog({
          apiOperationIds: ["updateWorkspace", "createWorkspace", "createWorkspace"],
          cliCommands: [],
        }),
        {
          apiOperationIds: ["createWorkspace", "updateWorkspace"],
          cliCommands: [],
        }
      )
    })
  )
})
