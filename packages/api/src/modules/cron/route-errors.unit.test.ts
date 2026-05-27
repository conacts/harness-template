import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { ApiError } from "../../errors.js"

import {
  CronSecretMissingError,
  CronUnauthorizedError,
  CronWorkflowStarterMissingError,
  CronWorkflowStartError,
  CronWorkspaceOutboxDrainError,
  CronWorkspaceOutboxPublisherMissingError,
  type CronRouteError,
} from "./errors.js"
import { runCronRouteEffect } from "./route-errors.js"

describe("cron route errors", () => {
  it.each([
    {
      error: new CronSecretMissingError(),
      expected: {
        code: "CRON_SECRET_MISSING",
        status: 500,
      },
    },
    {
      error: new CronUnauthorizedError(),
      expected: {
        code: "CRON_UNAUTHORIZED",
        status: 401,
      },
    },
    {
      error: new CronWorkflowStarterMissingError(),
      expected: {
        code: "CRON_WORKFLOW_STARTER_MISSING",
        status: 500,
      },
    },
    {
      error: new CronWorkflowStartError({ cause: new Error("workflow unavailable") }),
      expected: {
        code: "CRON_WORKFLOW_START_FAILED",
        status: 500,
      },
    },
    {
      error: new CronWorkspaceOutboxDrainError({ cause: new Error("database unavailable") }),
      expected: {
        code: "CRON_WORKSPACE_OUTBOX_DRAIN_FAILED",
        status: 500,
      },
    },
    {
      error: new CronWorkspaceOutboxPublisherMissingError(),
      expected: {
        code: "CRON_WORKSPACE_OUTBOX_PUBLISHER_MISSING",
        status: 500,
      },
    },
  ] satisfies Array<{
    error: CronRouteError
    expected: {
      code: string
      status: number
    }
  }>)("maps $expected.code route errors to API errors", async ({ error, expected }) => {
    await expect(runCronRouteEffect(Effect.fail(error))).rejects.toMatchObject({
      code: expected.code,
      status: expected.status,
    })

    await expect(runCronRouteEffect(Effect.fail(error))).rejects.toBeInstanceOf(ApiError)
  })
})
