import type { WorkspaceServiceEffect, WorkspaceServiceError } from "@repo/workspaces"
import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

export function runWorkspaceRouteEffect<T>(effect: WorkspaceServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toWorkspaceApiError))
}

export function toWorkspaceApiError(error: WorkspaceServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "WORKSPACE_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "WORKSPACE_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "WORKSPACE_ACCESS_READER_FAILED", error.message)
    case "WorkspaceAuditRecordError":
      return new ApiError(500, "WORKSPACE_AUDIT_RECORD_FAILED", error.message)
    case "WorkspaceOutboxEventNotFoundError":
      return new ApiError(500, "WORKSPACE_OUTBOX_EVENT_NOT_FOUND", error.message)
    case "WorkspaceOutboxPayloadError":
      return new ApiError(500, "WORKSPACE_OUTBOX_PAYLOAD_INVALID", error.message)
    case "WorkspaceOutboxRepositoryError":
      return new ApiError(500, "WORKSPACE_OUTBOX_REPOSITORY_FAILED", error.message)
    case "WorkspaceQueuePublishError":
      return new ApiError(500, "WORKSPACE_QUEUE_PUBLISH_FAILED", error.message)
    case "WorkspaceNotFoundError":
      return new ApiError(404, "WORKSPACE_NOT_FOUND", error.message)
    case "WorkspaceOrganizationForbiddenError":
      return new ApiError(403, "WORKSPACE_ORGANIZATION_FORBIDDEN", error.message)
    case "WorkspaceOrganizationRequiredError":
      return new ApiError(403, "WORKSPACE_ORGANIZATION_REQUIRED", error.message)
    case "WorkspaceRepositoryError":
      return new ApiError(500, "WORKSPACE_REPOSITORY_FAILED", error.message)
    case "WorkspaceSlugConflictError":
      return new ApiError(409, "WORKSPACE_SLUG_CONFLICT", error.message)
    case "WorkspaceUpdateEmptyError":
      return new ApiError(400, "WORKSPACE_UPDATE_EMPTY", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
