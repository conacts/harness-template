import { assert, describe, expect, it, vi } from "@effect/vitest"
import { Effect } from "effect"

import { CronWorkflowStartError, CronWorkflowStarterMissingError } from "./errors.js"
import { createCronService, type OrganizationDigestWorkflowStarter } from "./service.js"

const requestedAt = new Date("2026-05-19T00:00:00.000Z")

describe("cron service", () => {
  it.effect("starts the organization digest workflow through the Effect API", () =>
    Effect.gen(function* () {
      const workflows = createWorkflowStarterStub()
      const service = createCronService({
        now: () => requestedAt,
        workflows,
      })

      const result = yield* service.triggerOrganizationDigestEffect()

      assert.deepStrictEqual(result, {
        job: "organization-digest",
        ok: true,
        status: "started",
        workflowRunId: "run_123",
      })
      expect(workflows.startOrganizationDigestEffect).toHaveBeenCalledWith({
        requestedAt: requestedAt.toISOString(),
        trigger: "cron",
      })
    })
  )

  it.effect("fails when the workflow starter is missing", () =>
    Effect.gen(function* () {
      const service = createCronService({
        now: () => requestedAt,
      })

      const error = yield* Effect.flip(service.triggerOrganizationDigestEffect())

      assert.instanceOf(error, CronWorkflowStarterMissingError)
    })
  )

  it.effect("normalizes workflow starter failures", () =>
    Effect.gen(function* () {
      const service = createCronService({
        now: () => requestedAt,
        workflows: createWorkflowStarterStub({
          startOrganizationDigestEffect: vi.fn<
            NonNullable<OrganizationDigestWorkflowStarter["startOrganizationDigestEffect"]>
          >(() => Effect.fail(new Error("workflow unavailable"))),
        }),
      })

      const error = yield* Effect.flip(service.triggerOrganizationDigestEffect())

      assert.instanceOf(error, CronWorkflowStartError)
    })
  )
})

function createWorkflowStarterStub(
  overrides: Partial<OrganizationDigestWorkflowStarter> = {}
): OrganizationDigestWorkflowStarter {
  const startOrganizationDigest =
    overrides.startOrganizationDigest ??
    vi.fn<OrganizationDigestWorkflowStarter["startOrganizationDigest"]>(async () => ({
      runId: "run_123",
    }))

  return {
    startOrganizationDigest,
    startOrganizationDigestEffect:
      overrides.startOrganizationDigestEffect ??
      vi.fn<NonNullable<OrganizationDigestWorkflowStarter["startOrganizationDigestEffect"]>>(
        (input) => Effect.promise(() => startOrganizationDigest(input))
      ),
  }
}
