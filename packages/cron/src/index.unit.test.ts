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
    const vercelConfig: unknown = JSON.parse(
      readFileSync(new URL("../../../apps/api/vercel.json", import.meta.url), "utf8")
    )

    expect(() => {
      assertVercelCronDefinitions(readCronDefinitions(vercelConfig))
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

  it.each([
    "* * * * *",
    "*/15 0-23/2 1,15 1-12 *",
    "0,15,30,45 9-17 * 1,6,12 1-5",
    "5/10 * * * *",
  ] as const)("accepts the supported Vercel cron schedule %s", (schedule) => {
    expect(() =>
      defineCronJob({
        description: "Valid test job.",
        id: "organization-digest",
        routePath: "/organization-digest",
        schedule,
        status: "disabled-example",
      })
    ).not.toThrow()
  })

  it("rejects schedules that do not have five fields", () => {
    expect(() =>
      defineCronJob({
        description: "Invalid test job.",
        id: "organization-digest",
        routePath: "/organization-digest",
        schedule: "not-valid",
        status: "disabled-example",
      })
    ).toThrow(/five-field cron syntax/)
  })

  it.each([
    ["nonsensical tokens", "banana * * * *", /minute field/],
    ["minute overflow", "60 * * * *", /minute field/],
    ["hour overflow", "0 24 * * *", /hour field/],
    ["day-of-month underflow", "0 0 0 * *", /day-of-month field/],
    ["month overflow", "0 0 * 13 *", /month field/],
    ["named month", "0 0 * JAN *", /month field/],
    ["named weekday", "0 0 * * MON", /day-of-week field/],
    ["reversed range", "20-10 * * * *", /minute field/],
    ["zero step", "*/0 * * * *", /minute field/],
    ["minute step above maximum", "*/60 * * * *", /minute field/],
    ["hour step above maximum", "* */24 * * *", /hour field/],
    ["day-of-week step above maximum", "* * * * */7", /day-of-week field/],
    ["empty list item", "1,,2 * * * *", /minute field/],
  ] as const)("rejects %s", (_name, schedule, expected) => {
    expect(() =>
      defineCronJob({
        description: "Invalid test job.",
        id: "organization-digest",
        routePath: "/organization-digest",
        schedule,
        status: "disabled-example",
      })
    ).toThrow(expected)
  })

  it("rejects simultaneously constrained day fields", () => {
    expect(() =>
      defineCronJob({
        description: "Invalid day fields test job.",
        id: "organization-digest",
        routePath: "/organization-digest",
        schedule: "0 0 1 * 1",
        status: "disabled-example",
      })
    ).toThrow(/Day-of-month and day-of-week cannot both be constrained/)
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
          id: "other",
          routePath: "/organization-digest",
          schedule: "1 8 * * *",
          status: "disabled-example",
        }),
      })
    ).toThrow(/Duplicate cron job path/)
  })

  it("allows distinct cron jobs to share a schedule", () => {
    expect(() =>
      defineCronJobs({
        first: organizationDigestCronJob,
        second: defineCronJob({
          description: "Same schedule test job.",
          id: "other",
          routePath: "/other",
          schedule: "0 8 * * *",
          status: "disabled-example",
        }),
      })
    ).not.toThrow()
  })
})

function readCronDefinitions(value: unknown): ReturnType<typeof createVercelCronDefinitions> {
  if (
    typeof value !== "object" ||
    value === null ||
    !("crons" in value) ||
    !isUnknownArray(value.crons)
  ) {
    throw new Error("Expected apps/api/vercel.json to define a cron array.")
  }

  return value.crons.map((cron) => {
    if (
      typeof cron !== "object" ||
      cron === null ||
      !("path" in cron) ||
      typeof cron.path !== "string" ||
      !("schedule" in cron) ||
      typeof cron.schedule !== "string"
    ) {
      throw new Error(
        "Expected every Vercel cron entry to contain string path and schedule fields."
      )
    }

    return {
      path: cron.path,
      schedule: cron.schedule,
    }
  })
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}
