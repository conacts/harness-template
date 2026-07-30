import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { AgentsApiServiceError } from "./errors.js"
import type { AgentsApiServiceEffect } from "./service.js"

export function runAgentsRouteEffect<T>(effect: AgentsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toAgentsApiError))
}

export function toAgentsApiError(error: AgentsApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "AGENT_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "AGENT_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "AGENT_ACCESS_READER_FAILED", error.message)
    case "AgentsAuditRecordError":
      return new ApiError(500, "AGENT_AUDIT_FAILED", error.message)
    case "AgentsArtifactLinkNotFoundError":
      return new ApiError(404, "AGENT_ARTIFACT_LINK_NOT_FOUND", error.message)
    case "AgentsArtifactLinkValidationError":
      return new ApiError(500, "AGENT_ARTIFACT_LINK_VALIDATION_FAILED", error.message)
    case "AgentsConfigurationError":
      return new ApiError(500, "INTERNAL_SERVER_ERROR", error.message)
    case "AgentsInputError":
      return new ApiError(400, "AGENT_VALIDATION_FAILED", error.message)
    case "AgentsInvalidCursorError":
      return new ApiError(400, "AGENT_CURSOR_INVALID", error.message)
    case "AgentsLinkMismatchError":
      return new ApiError(409, "AGENT_LINK_MISMATCH", error.message)
    case "AgentsNotFoundError":
      return new ApiError(404, "AGENT_RESOURCE_NOT_FOUND", error.message)
    case "AgentsOrganizationRequiredError":
      return new ApiError(403, "AGENT_ORGANIZATION_REQUIRED", error.message)
    case "AgentsRepositoryError":
      return new ApiError(500, "AGENT_REPOSITORY_FAILED", error.message)
    case "AgentsScopeMismatchError":
      return new ApiError(403, "AGENT_SCOPE_MISMATCH", error.message)
    case "AgentsStateError":
      return new ApiError(409, "AGENT_INVALID_STATE", error.message)
    case "AgentsToolApprovalRequiredError":
      return new ApiError(409, "AGENT_TOOL_APPROVAL_REQUIRED", error.message)
    case "AgentsToolPermissionError":
      return new ApiError(403, "AGENT_TOOL_PERMISSION_DENIED", error.message)
    case "AgentsToolRegistryError":
      return new ApiError(500, "AGENT_TOOL_REGISTRY_FAILED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
