import { readFileSync } from "node:fs"

import { createVercelCronDefinitions } from "@repo/cron"
import { queueTopicNames } from "@repo/queues"
import { describe, expect, it } from "vitest"

type VercelQueueTrigger = {
  readonly initialDelaySeconds?: number
  readonly retryAfterSeconds?: number
  readonly topic?: string
  readonly type?: string
}

type VercelFunctionConfig = {
  readonly experimentalTriggers?: VercelQueueTrigger[]
}

type ApiVercelConfig = {
  readonly crons?: ReturnType<typeof createVercelCronDefinitions>
  readonly functions?: Record<string, VercelFunctionConfig>
  readonly relatedProjects?: string[]
}

const vercelConfig = JSON.parse(
  readFileSync(new URL("../vercel.json", import.meta.url), "utf8")
) as ApiVercelConfig

describe("apps/api Vercel project config", () => {
  it("keeps source cron config aligned with package definitions", () => {
    expect(vercelConfig.crons).toEqual(createVercelCronDefinitions())
  })

  it("keeps the workspace queue consumer trigger aligned with queue topics", () => {
    expect(
      vercelConfig.functions?.["src/queues/workspace-events.ts"]?.experimentalTriggers
    ).toEqual([
      {
        type: "queue/v2beta",
        topic: queueTopicNames.workspaceEvents,
        retryAfterSeconds: 60,
        initialDelaySeconds: 0,
      },
    ])
  })

  it("documents API related project metadata as Vercel project ids", () => {
    expect(vercelConfig.relatedProjects).toHaveLength(2)
    expect(new Set(vercelConfig.relatedProjects).size).toBe(vercelConfig.relatedProjects?.length)
    expect(
      vercelConfig.relatedProjects?.every((projectId) => /^prj_[A-Za-z0-9]+$/.test(projectId))
    ).toBe(true)
  })
})
