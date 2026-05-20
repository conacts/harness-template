import { Result } from "better-result"

import { ApiError } from "../../errors.js"

import type { ProjectServiceError } from "./errors.js"
import type { ProjectServiceResult } from "./service.js"

export function unwrapProjectResult<T>(result: ProjectServiceResult<T>): T {
  if (Result.isError(result)) {
    throw toProjectApiError(result.error)
  }

  return result.value
}

export function toProjectApiError(error: ProjectServiceError): ApiError {
  switch (error._tag) {
    case "ProjectNotFoundError":
      return new ApiError(404, "PROJECT_NOT_FOUND", error.message)
    case "ProjectOrganizationForbiddenError":
      return new ApiError(403, "PROJECT_ORGANIZATION_FORBIDDEN", error.message)
    case "ProjectOrganizationRequiredError":
      return new ApiError(403, "PROJECT_ORGANIZATION_REQUIRED", error.message)
    case "ProjectUpdateEmptyError":
      return new ApiError(400, "PROJECT_UPDATE_EMPTY", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
