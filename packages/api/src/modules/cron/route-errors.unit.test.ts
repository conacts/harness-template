import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { ApiError } from "../../errors.js"

import { CronUnauthorizedError } from "./errors.js"
import { runCronRouteEffect } from "./route-errors.js"

describe("cron route errors", () => {
  it("rejects with mapped API errors when running cron route effects", async () => {
    await expect(
      runCronRouteEffect(Effect.fail(new CronUnauthorizedError()))
    ).rejects.toMatchObject({
      code: "CRON_UNAUTHORIZED",
      status: 401,
    })

    await expect(
      runCronRouteEffect(Effect.fail(new CronUnauthorizedError()))
    ).rejects.toBeInstanceOf(ApiError)
  })
})
