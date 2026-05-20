import { beforeEach, describe, expect, it, vi } from "vitest"

import { organizationDigestWorkflow } from "./organization-digest.js"
import { createWorkflowStarter } from "./service.js"

type StartWorkflowMock = (workflow: unknown, args: readonly unknown[]) => Promise<{ runId: string }>

const startMock = vi.hoisted(() => vi.fn<StartWorkflowMock>())

vi.mock("workflow/api", () => ({
  start: startMock,
}))

describe("createWorkflowStarter", () => {
  beforeEach(() => {
    startMock.mockReset()
  })

  it("starts the organization digest workflow", async () => {
    startMock.mockResolvedValue({
      runId: "run_123",
    })
    const starter = createWorkflowStarter()
    const input = {
      requestedAt: "2026-05-20T00:00:00.000Z",
      trigger: "cron" as const,
    }

    await expect(starter.startOrganizationDigest(input)).resolves.toEqual({
      runId: "run_123",
    })
    expect(startMock).toHaveBeenCalledWith(organizationDigestWorkflow, [input])
  })
})
