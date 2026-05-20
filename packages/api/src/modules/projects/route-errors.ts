import { Result } from "better-result"
import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { ProjectServiceError } from "./errors.js"
import type { ProjectServiceEffect, ProjectServiceResult } from "./service.js"

export function runProjectRouteEffect<T>(effect: ProjectServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toProjectApiError))
}

export function unwrapProjectResult<T>(result: ProjectServiceResult<T>): T {
  if (Result.isError(result)) {
    throw toProjectApiError(result.error)
  }

  return result.value
}

export function toProjectApiError(error: ProjectServiceError): ApiError {
  switch (error._tag) {
    case "ProjectEventPublishError":
      return new ApiError(500, "PROJECT_EVENT_PUBLISH_FAILED", error.message)
    case "ProjectNotFoundError":
      return new ApiError(404, "PROJECT_NOT_FOUND", error.message)
    case "ProjectOrganizationForbiddenError":
      return new ApiError(403, "PROJECT_ORGANIZATION_FORBIDDEN", error.message)
    case "ProjectOrganizationRequiredError":
      return new ApiError(403, "PROJECT_ORGANIZATION_REQUIRED", error.message)
    case "ProjectRepositoryError":
      return new ApiError(500, "PROJECT_REPOSITORY_FAILED", error.message)
    case "ProjectUpdateEmptyError":
      return new ApiError(400, "PROJECT_UPDATE_EMPTY", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
