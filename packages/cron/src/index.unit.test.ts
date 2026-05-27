import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import {
  assertVercelCronDefinitions,
  cronJobDefinitions,
  createVercelCronDefinitions,
  defineCronJob,
  defineCronJobs,
  organizationDigestCronJob,
  workspaceOutboxDrainCronJob,
} from "./index.js"

describe("cron definitions", () => {
  it("exposes keyed cron job definitions", () => {
    expect(cronJobDefinitions.organizationDigest).toBe(organizationDigestCronJob)
    expect(cronJobDefinitions.workspaceOutboxDrain).toBe(workspaceOutboxDrainCronJob)
  })

  it("defines the organization digest cron job", () => {
    expect(organizationDigestCronJob).toEqual({
      description: "Start the daily organization digest workflow.",
      id: "organization-digest",
      path: "/api/cron/organization-digest",
      routePath: "/organization-digest",
      schedule: "0 8 * * *",
    })
  })

  it("defines the workspace outbox drain cron job", () => {
    expect(workspaceOutboxDrainCronJob).toEqual({
      description: "Drain retryable workspace outbox events.",
      id: "workspace-outbox-drain",
      path: "/api/cron/workspace-outbox-drain",
      routePath: "/workspace-outbox-drain",
      schedule: "*/10 * * * *",
    })
  })

  it("creates Vercel cron definitions", () => {
    expect(createVercelCronDefinitions()).toEqual([
      {
        path: "/api/cron/organization-digest",
        schedule: "0 8 * * *",
      },
      {
        path: "/api/cron/workspace-outbox-drain",
        schedule: "*/10 * * * *",
      },
    ])
  })

  it("accepts matching Vercel cron definitions", () => {
    expect(() => assertVercelCronDefinitions(createVercelCronDefinitions())).not.toThrow()
  })

  it("keeps apps/api/vercel.json aligned with package definitions", () => {
    const vercelConfig = JSON.parse(
      readFileSync(new URL("../../../apps/api/vercel.json", import.meta.url), "utf8")
    ) as {
      crons?: ReturnType<typeof createVercelCronDefinitions>
    }

    expect(() => assertVercelCronDefinitions(vercelConfig.crons)).not.toThrow()
  })

  it("rejects Vercel cron drift", () => {
    expect(() =>
      assertVercelCronDefinitions([
        {
          path: "/api/cron/organization-digest",
          schedule: "0 9 * * *",
        },
      ])
    ).toThrow(/does not match @repo\/cron definitions/)
  })

  it("rejects invalid cron schedules", () => {
    expect(() =>
      defineCronJob({
        description: "Invalid test job.",
        id: "organization-digest",
        routePath: "/organization-digest",
        schedule: "not-valid" as never,
      })
    ).toThrow(/five-field cron syntax/)
  })

  it("rejects full API paths as module route paths", () => {
    expect(() =>
      defineCronJob({
        description: "Invalid test job.",
        id: "organization-digest",
        routePath: "/api/cron/organization-digest" as never,
        schedule: "0 8 * * *",
      })
    ).toThrow(/module-local path/)
  })

  it("rejects duplicate cron job ids", () => {
    expect(() =>
      defineCronJobs({
        first: organizationDigestCronJob,
        second: defineCronJob({
          description: "Invalid duplicate id test job.",
          id: "organization-digest",
          routePath: "/other",
          schedule: "1 8 * * *",
        }),
      })
    ).toThrow(/Duplicate cron job id/)
  })

  it("rejects duplicate cron job paths", () => {
    expect(() =>
      defineCronJobs({
        first: organizationDigestCronJob,
        second: defineCronJob({
          description: "Invalid duplicate path test job.",
          id: "other" as never,
          routePath: "/organization-digest",
          schedule: "1 8 * * *",
        }),
      })
    ).toThrow(/Duplicate cron job path/)
  })

  it("rejects duplicate cron job schedules", () => {
    expect(() =>
      defineCronJobs({
        first: organizationDigestCronJob,
        second: defineCronJob({
          description: "Invalid duplicate schedule test job.",
          id: "other" as never,
          routePath: "/other",
          schedule: "0 8 * * *",
        }),
      })
    ).toThrow(/Duplicate cron job schedule/)
  })
})
