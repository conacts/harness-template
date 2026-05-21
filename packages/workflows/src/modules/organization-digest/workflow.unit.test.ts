import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { WorkflowInputInvalidError } from "../../errors.js"
import {
  collectOrganizationDigestContextEffect,
  completeOrganizationDigestEffect,
  organizationDigestWorkflow,
} from "./workflow.js"

describe("organizationDigestWorkflow", () => {
  it("completes the organization digest workflow", async () => {
    await expect(
      organizationDigestWorkflow({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
    ).resolves.toEqual({
      digestId: null,
      organizationsScanned: 0,
      status: "completed",
    })
  })

  it.effect("exposes Effect-backed step programs", () =>
    Effect.gen(function* () {
      const context = yield* collectOrganizationDigestContextEffect({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
      const result = yield* completeOrganizationDigestEffect(context)

      assert.deepStrictEqual(result, {
        digestId: null,
        organizationsScanned: 0,
        status: "completed",
      })
    })
  )

  it("rejects invalid workflow input", async () => {
    await expect(
      organizationDigestWorkflow({
        requestedAt: "not-a-date",
        trigger: "manual",
      })
    ).rejects.toBeInstanceOf(WorkflowInputInvalidError)
  })
})
