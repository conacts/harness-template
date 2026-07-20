import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"
import { toWorkspaceApiError } from "../workspaces/index.js"

import type { DashboardServiceError } from "./errors.js"
import type { DashboardServiceEffect } from "./service.js"

export function runDashboardRouteEffect<T>(effect: DashboardServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toDashboardApiError))
}

export function toDashboardApiError(error: DashboardServiceError): ApiError {
  switch (error._tag) {
    case "DashboardOrganizationRequiredError":
      return new ApiError(403, "DASHBOARD_ORGANIZATION_REQUIRED", error.message)
    case "DashboardReadError":
      return new ApiError(500, "DASHBOARD_READ_FAILED", error.message)
    default:
      return toWorkspaceApiError(error)
  }
}
