import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createInMemoryWorkspaceRepository } from "./repository.js"
import { buildWorkspaceRecord } from "./factories/index.js"
import { workspaceRecordTimestamp } from "./types.js"

describe("memory workspace repository ordering", () => {
  it.effect("uses id as the final descending tie-breaker for lists and summaries", () =>
    Effect.gen(function* () {
      const records = [
        "workspace_tie_x_a",
        "workspace_tie_x😀",
        "workspace_tie_x-a",
        "workspace_tie_x\uE000",
        "workspace_tie_xé",
      ].map((id, index) =>
        buildWorkspaceRecord({
          createdAt: workspaceRecordTimestamp,
          id,
          organizationId: "org_1",
          slug: `workspace-tie-${index}`,
        })
      )
      const { repository } = createInMemoryWorkspaceRepository(records)

      const listed = yield* repository.listWorkspacesEffect({ organizationId: "org_1" })
      const summary = yield* repository.getWorkspaceSummaryEffect({ organizationId: "org_1" })
      const expected = [
        "workspace_tie_x😀",
        "workspace_tie_x\uE000",
        "workspace_tie_xé",
        "workspace_tie_x_a",
        "workspace_tie_x-a",
      ]

      assert.deepStrictEqual(
        listed.map((record) => record.id),
        expected
      )
      assert.deepStrictEqual(
        summary.workspaces.map((record) => record.id),
        expected.slice(0, 3)
      )
    })
  )
})
