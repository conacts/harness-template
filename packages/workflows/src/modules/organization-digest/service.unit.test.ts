import { beforeEach, describe, expect, it, vi } from "vitest"

import { createOrganizationDigestWorkflowStarter } from "./service.js"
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
      trigger: "cron" as const,
    }

    await expect(starter.startOrganizationDigest(input)).resolves.toEqual({
      runId: "run_123",
    })
    expect(startMock).toHaveBeenCalledWith(organizationDigestWorkflow, [input])
  })

  it("rejects invalid workflow input before starting a run", async () => {
    const starter = createOrganizationDigestWorkflowStarter()

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "not-a-date",
        trigger: "cron",
      })
    ).rejects.toThrow(/Invalid ISO datetime/)
    expect(startMock).not.toHaveBeenCalled()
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
    ).rejects.toThrow(/Too small/)
  })
})
