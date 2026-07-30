import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { buildAgentRunRecord } from "./factories/index.js"
import { createMemoryAgentsRepository } from "./repository.js"

const organizationId = "org_pagination"
const workspaceId = "workspace_pagination"

describe("memory agents repository pagination", () => {
  it.effect("traverses deterministic keyset pages without duplicates or skips", () =>
    Effect.gen(function* () {
      const repository = createMemoryAgentsRepository({
        runs: [
          buildRun("run_6", "2026-01-03T00:00:00.000Z"),
          buildRun("run_5", "2026-01-03T00:00:00.000Z"),
          buildRun("run_4", "2026-01-02T00:00:00.000Z"),
          buildRun("run_3", "2026-01-02T00:00:00.000Z"),
          buildRun("run_2", "2026-01-01T00:00:00.000Z"),
          buildRun("run_1", "2026-01-01T00:00:00.000Z"),
          buildRun("other_workspace", "2026-01-04T00:00:00.000Z", {
            workspaceId: "workspace_other",
          }),
          buildRun("other_org", "2026-01-05T00:00:00.000Z", {
            organizationId: "org_other",
          }),
        ],
      })
      const first = yield* repository.listAgentRunsPageEffect({
        limit: 2,
        organizationId,
        workspaceId,
      })
      const second = yield* repository.listAgentRunsPageEffect({
        cursor: first.nextAnchor ?? undefined,
        limit: 2,
        organizationId,
        workspaceId,
      })
      const third = yield* repository.listAgentRunsPageEffect({
        cursor: second.nextAnchor ?? undefined,
        limit: 2,
        organizationId,
        workspaceId,
      })

      assert.deepStrictEqual(
        first.runs.map(({ id }) => id),
        ["run_6", "run_5"]
      )
      assert.deepStrictEqual(
        second.runs.map(({ id }) => id),
        ["run_4", "run_3"]
      )
      assert.deepStrictEqual(
        third.runs.map(({ id }) => id),
        ["run_2", "run_1"]
      )
      assert.strictEqual(first.total, 6)
      assert.strictEqual(second.total, 6)
      assert.strictEqual(third.total, 6)
      assert.isNotNull(first.nextAnchor)
      assert.isNotNull(second.nextAnchor)
      assert.isNull(third.nextAnchor)
    })
  )

  it.effect("returns truthful filtered totals and a terminal empty page", () =>
    Effect.gen(function* () {
      const repository = createMemoryAgentsRepository({
        runs: [
          buildRun("run_running", "2026-01-02T00:00:00.000Z"),
          buildRun("run_completed", "2026-01-01T00:00:00.000Z", {
            status: "completed",
          }),
        ],
      })
      const completed = yield* repository.listAgentRunsPageEffect({
        limit: 1,
        organizationId,
        status: "completed",
        workspaceId,
      })
      const terminal = yield* repository.listAgentRunsPageEffect({
        cursor: {
          createdAt: new Date("2000-01-01T00:00:00.000Z"),
          id: "before_all_runs",
        },
        limit: 1,
        organizationId,
        workspaceId,
      })

      assert.deepStrictEqual(
        completed.runs.map(({ id }) => id),
        ["run_completed"]
      )
      assert.strictEqual(completed.total, 1)
      assert.isNull(completed.nextAnchor)
      assert.deepStrictEqual(terminal.runs, [])
      assert.strictEqual(terminal.total, 2)
      assert.isNull(terminal.nextAnchor)
    })
  )
})

function buildRun(
  id: string,
  createdAt: string,
  overrides: Partial<ReturnType<typeof buildAgentRunRecord>> = {}
) {
  return buildAgentRunRecord({
    createdAt: new Date(createdAt),
    id,
    organizationId,
    workspaceId,
    ...overrides,
  })
}
