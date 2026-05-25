import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { EvidenceApiServiceError } from "./errors.js"
import type { EvidenceApiServiceEffect } from "./service.js"

export function runEvidenceRouteEffect<T>(effect: EvidenceApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toEvidenceApiError))
}

export function toEvidenceApiError(error: EvidenceApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "EVIDENCE_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "EVIDENCE_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "EVIDENCE_ACCESS_READER_FAILED", error.message)
    case "EvidenceAuditRecordError":
      return new ApiError(500, "EVIDENCE_AUDIT_RECORD_FAILED", error.message)
    case "EvidenceClaimUnchangedError":
      return new ApiError(409, "EVIDENCE_CLAIM_UNCHANGED", error.message)
    case "EvidenceCitationConflictError":
      return new ApiError(409, "EVIDENCE_CITATION_CONFLICT", error.message)
    case "EvidenceInputError":
      return new ApiError(400, "EVIDENCE_VALIDATION_FAILED", error.message)
    case "EvidenceNotFoundError":
      return new ApiError(404, "EVIDENCE_RESOURCE_NOT_FOUND", error.message)
    case "EvidenceOrganizationForbiddenError":
      return new ApiError(403, "EVIDENCE_ORGANIZATION_FORBIDDEN", error.message)
    case "EvidenceRepositoryError":
      return new ApiError(500, "EVIDENCE_REPOSITORY_FAILED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
