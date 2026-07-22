import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { ExportsApiServiceError } from "./errors.js"
import type { ExportsApiServiceEffect } from "./service.js"

export function runExportsRouteEffect<T>(effect: ExportsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toExportsApiError))
}

export function toExportsApiError(error: ExportsApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "EXPORT_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "EXPORT_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "EXPORT_ACCESS_READER_FAILED", error.message)
    case "ExportAuditRecordError":
      return new ApiError(500, "EXPORT_AUDIT_RECORD_FAILED", error.message)
    case "ExportInputError":
      return new ApiError(400, "EXPORT_VALIDATION_FAILED", error.message)
    case "ExportInvalidStateError":
      return new ApiError(409, "EXPORT_INVALID_STATE", error.message)
    case "ExportNotFoundError":
      return new ApiError(404, "EXPORT_NOT_FOUND", error.message)
    case "ExportRenderError":
      return new ApiError(400, "EXPORT_RENDER_FAILED", error.message)
    case "ExportRepositoryError":
      return new ApiError(500, "EXPORT_REPOSITORY_FAILED", error.message)
    case "ExportStorageError":
      return new ApiError(502, "EXPORT_STORAGE_FAILED", error.message)
    case "ExportSourceResourceNotFoundError":
      return new ApiError(404, "EXPORT_SOURCE_RESOURCE_NOT_FOUND", error.message)
    case "ExportSourceResourceValidationError":
      return new ApiError(500, "EXPORT_SOURCE_RESOURCE_VALIDATION_FAILED", error.message)
    case "ExportsOrganizationForbiddenError":
      return new ApiError(403, "EXPORTS_ORGANIZATION_FORBIDDEN", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
