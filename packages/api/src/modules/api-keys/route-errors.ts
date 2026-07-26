import { isOrganizationApiKeyError } from "@repo/auth"

import { ApiError } from "../../errors.js"

export function mapOrganizationApiKeyRouteError(error: unknown): unknown {
  if (!isOrganizationApiKeyError(error)) {
    return error
  }

  switch (error.code) {
    case "AUTH_ORGANIZATION_API_KEY_PERMISSION_DENIED":
      return new ApiError(
        403,
        "ORGANIZATION_API_KEY_PERMISSION_DENIED",
        "The active organization membership cannot perform this API key operation."
      )
    case "AUTH_API_KEY_NOT_FOUND":
      return new ApiError(
        404,
        "ORGANIZATION_API_KEY_NOT_FOUND",
        "API key was not found for the active organization."
      )
    case "AUTH_ORGANIZATION_API_KEY_CONFIG_UNSUPPORTED":
    case "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID":
    case "AUTH_API_KEY_CONFIG_UNKNOWN":
    case "AUTH_API_KEY_LIMIT_EXCEEDED":
    case "AUTH_API_KEY_OWNER_CONFLICT":
    case "AUTH_API_KEY_OWNER_FILTER_CONFLICT":
    case "AUTH_API_KEY_OWNER_REQUIRED":
    case "AUTH_API_KEY_OWNER_TYPE_MISMATCH":
    case "AUTH_API_KEY_PAGINATION_INVALID":
      return new ApiError(400, "ORGANIZATION_API_KEY_VALIDATION_FAILED", error.message)
    case "AUTH_ORGANIZATION_API_KEY_AUDIT_FAILED":
      return new ApiError(
        503,
        "ORGANIZATION_API_KEY_AUDIT_FAILED",
        "API key state may have changed, but required audit history is unavailable. Refresh to confirm persisted state."
      )
    case "AUTH_API_KEY_OPERATION_FAILED":
    case "AUTH_API_KEY_RAW_KEY_MISSING":
    case "AUTH_API_KEY_VERIFICATION_FAILED":
    default:
      return new ApiError(
        500,
        "ORGANIZATION_API_KEY_OPERATION_FAILED",
        "API key settings are temporarily unavailable."
      )
  }
}
