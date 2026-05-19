import { ApiError } from "../../errors.js"

export function createProjectNotFoundError() {
  return new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.")
}

export function createProjectOrganizationForbiddenError() {
  return new ApiError(
    403,
    "PROJECT_ORGANIZATION_FORBIDDEN",
    "Project routes require an organization-scoped API key for the requested organization."
  )
}

export function createProjectOrganizationRequiredError() {
  return new ApiError(
    403,
    "PROJECT_ORGANIZATION_REQUIRED",
    "Project routes require an organization-scoped API key."
  )
}

export function createProjectUpdateEmptyError() {
  return new ApiError(400, "PROJECT_UPDATE_EMPTY", "At least one project field must be provided.")
}
