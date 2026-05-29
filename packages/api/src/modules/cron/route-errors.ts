import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { CronRouteError } from "./errors.js"

export function runCronRouteEffect<T>(effect: Effect.Effect<T, CronRouteError>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toCronApiError))
}

export function toCronApiError(error: CronRouteError): ApiError {
  switch (error._tag) {
    case "CronSecretMissingError":
      return new ApiError(500, "CRON_SECRET_MISSING", error.message)
    case "CronUnauthorizedError":
      return new ApiError(401, "CRON_UNAUTHORIZED", error.message)
    case "CronWorkflowStarterMissingError":
      return new ApiError(500, "CRON_WORKFLOW_STARTER_MISSING", error.message)
    case "CronWorkflowStartError":
      return new ApiError(500, "CRON_WORKFLOW_START_FAILED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
