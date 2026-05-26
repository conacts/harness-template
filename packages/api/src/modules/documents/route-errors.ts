import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { DocumentsApiServiceError } from "./errors.js"
import type { DocumentsApiServiceEffect } from "./service.js"

export function runDocumentsRouteEffect<T>(effect: DocumentsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toDocumentsApiError))
}

export function toDocumentsApiError(error: DocumentsApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "DOCUMENT_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "DOCUMENT_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "DOCUMENT_ACCESS_READER_FAILED", error.message)
    case "DocumentsAuditRecordError":
      return new ApiError(500, "DOCUMENT_AUDIT_FAILED", error.message)
    case "DocumentOrganizationForbiddenError":
      return new ApiError(403, "DOCUMENT_ORGANIZATION_FORBIDDEN", error.message)
    case "DocumentStorageOperationError":
      return new ApiError(500, "DOCUMENT_STORAGE_OBJECT_FAILED", error.message)
    case "DocumentStorageObjectNotFoundError":
      return new ApiError(404, "DOCUMENT_STORAGE_OBJECT_NOT_FOUND", error.message)
    case "DocumentVersionContentMismatchError":
      return new ApiError(400, "DOCUMENT_VERSION_CONTENT_MISMATCH", error.message)
    case "DocumentsInputError":
      return new ApiError(400, "DOCUMENT_VALIDATION_FAILED", error.message)
    case "DocumentsNotFoundError":
      return new ApiError(404, "DOCUMENT_RESOURCE_NOT_FOUND", error.message)
    case "DocumentsParserError":
      return new ApiError(500, "DOCUMENT_PARSER_FAILED", error.message)
    case "DocumentsParseResultError":
      return new ApiError(400, "DOCUMENT_PARSE_RESULT_INVALID", error.message)
    case "DocumentsParseRunStateError":
      return new ApiError(409, "DOCUMENT_PARSE_RUN_STATE", error.message)
    case "DocumentsVersionStateError":
      return new ApiError(409, "DOCUMENT_VERSION_STATE", error.message)
    case "DocumentsRepositoryError":
      return new ApiError(500, "DOCUMENT_REPOSITORY_FAILED", error.message)
    case "DocumentsStorageObjectError":
      return new ApiError(500, "DOCUMENT_STORAGE_OBJECT_FAILED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
