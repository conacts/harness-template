import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { beforeEach, vi } from "vitest"

import {
  WorkflowInputInvalidError,
  WorkflowResultInvalidError,
  WorkflowStartError,
} from "../../errors.js"
import { createOrganizationDigestWorkflowStarter } from "./service.js"
import type { OrganizationDigestWorkflowInput } from "./schemas.js"
import { organizationDigestWorkflow } from "./workflow.js"

type StartWorkflowMock = (workflow: unknown, args: readonly unknown[]) => Promise<{ runId: string }>

const startMock = vi.hoisted(() => vi.fn<StartWorkflowMock>())

vi.mock("workflow/api", () => ({
  start: startMock,
}))

describe("createOrganizationDigestWorkflowStarter", () => {
  beforeEach(() => {
    startMock.mockReset()
  })

  it("starts the organization digest workflow", async () => {
    startMock.mockResolvedValue({
      runId: "run_123",
    })
    const starter = createOrganizationDigestWorkflowStarter()
    const input = {
      requestedAt: "2026-05-20T00:00:00.000Z",
      trigger: "cron",
    } satisfies OrganizationDigestWorkflowInput

    await expect(starter.startOrganizationDigest(input)).resolves.toEqual({
      runId: "run_123",
    })
    expect(startMock).toHaveBeenCalledWith(organizationDigestWorkflow, [input])
  })

  it.effect("starts the organization digest workflow through the Effect API", () =>
    Effect.gen(function* () {
      startMock.mockResolvedValue({
        runId: "run_123",
      })
      const starter = createOrganizationDigestWorkflowStarter()
      const input = {
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      } satisfies OrganizationDigestWorkflowInput

      const run = yield* starter.startOrganizationDigestEffect(input)

      assert.deepStrictEqual(run, {
        runId: "run_123",
      })
      expect(startMock).toHaveBeenCalledWith(organizationDigestWorkflow, [input])
    })
  )

  it("rejects invalid workflow input before starting a run", async () => {
    const starter = createOrganizationDigestWorkflowStarter()

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "not-a-date",
        trigger: "cron",
      })
    ).rejects.toBeInstanceOf(WorkflowInputInvalidError)
    expect(startMock).not.toHaveBeenCalled()
  })

  it("rejects workflow start failures", async () => {
    startMock.mockRejectedValue(new Error("workflow unavailable"))
    const starter = createOrganizationDigestWorkflowStarter()

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
    ).rejects.toBeInstanceOf(WorkflowStartError)
  })

  it("rejects invalid workflow run responses", async () => {
    startMock.mockResolvedValue({
      runId: "",
    })
    const starter = createOrganizationDigestWorkflowStarter()

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
    ).rejects.toBeInstanceOf(WorkflowResultInvalidError)
  })
})
