import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import {
  assertVercelCronDefinitions,
  cronJobDefinitions,
  createVercelCronDefinitions,
  defineCronJob,
  defineCronJobs,
  hasEnabledCronJobs,
  organizationDigestCronJob,
} from "./index.js"

describe("cron definitions", () => {
  it("exposes keyed cron job definitions", () => {
    expect(cronJobDefinitions.organizationDigest).toBe(organizationDigestCronJob)
  })

  it("defines the organization digest cron job", () => {
    expect(organizationDigestCronJob).toEqual({
      description:
        "Example daily organization digest workflow; disabled until product behavior exists.",
      id: "organization-digest",
      path: "/api/cron/organization-digest",
      routePath: "/organization-digest",
      schedule: "0 8 * * *",
      status: "disabled-example",
    })
  })

  it("does not schedule disabled examples", () => {
    expect(createVercelCronDefinitions()).toEqual([])
    expect(hasEnabledCronJobs()).toBe(false)
  })

  it("schedules enabled product jobs", () => {
    const enabledJob = defineCronJob({
      description: "Enabled test job.",
      id: "organization-digest",
      routePath: "/organization-digest",
      schedule: "0 8 * * *",
      status: "enabled-product",
    })

    expect(createVercelCronDefinitions([enabledJob])).toEqual([
      { path: "/api/cron/organization-digest", schedule: "0 8 * * *" },
    ])
    expect(hasEnabledCronJobs([enabledJob])).toBe(true)
  })

  it("accepts matching Vercel cron definitions", () => {
    expect(() => {
      assertVercelCronDefinitions(createVercelCronDefinitions())
    }).not.toThrow()
  })

  it("keeps apps/api/vercel.json aligned with package definitions", () => {
    const vercelConfig = JSON.parse(
      readFileSync(new URL("../../../apps/api/vercel.json", import.meta.url), "utf8")
    ) as {
      crons?: ReturnType<typeof createVercelCronDefinitions>
    }

    expect(() => {
      assertVercelCronDefinitions(vercelConfig.crons)
    }).not.toThrow()
  })

  it("rejects Vercel cron drift", () => {
    expect(() => {
      assertVercelCronDefinitions([
        {
          path: "/api/cron/organization-digest",
          schedule: "0 9 * * *",
        },
      ])
    }).toThrow(/does not match @repo\/cron definitions/)
  })

  it("rejects invalid cron schedules", () => {
    expect(() =>
      defineCronJob({
        description: "Invalid test job.",
        id: "organization-digest",
        routePath: "/organization-digest",
        schedule: "not-valid" as never,
        status: "disabled-example",
      })
    ).toThrow(/five-field cron syntax/)
  })

  it("rejects full API paths as module route paths", () => {
    expect(() =>
      defineCronJob({
        description: "Invalid test job.",
        id: "organization-digest",
        routePath: "/api/cron/organization-digest",
        schedule: "0 8 * * *",
        status: "disabled-example",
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
          status: "disabled-example",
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
          status: "disabled-example",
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
          status: "disabled-example",
        }),
      })
    ).toThrow(/Duplicate cron job schedule/)
  })
})
