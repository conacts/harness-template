import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { AiApiServiceError } from "./errors.js"
import type { AiApiServiceEffect } from "./service.js"

export function runAiRouteEffect<T>(effect: AiApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toAiApiError))
}

export function toAiApiError(error: AiApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "AI_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "AI_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "AI_ACCESS_READER_FAILED", error.message)
    case "AiAuditRecordError":
      return new ApiError(500, "AI_AUDIT_FAILED", error.message)
    case "AiConfigurationError":
      return new ApiError(500, "AI_CONFIGURATION_FAILED", error.message)
    case "AiGenerationNotFoundError":
      return new ApiError(404, "AI_GENERATION_NOT_FOUND", error.message)
    case "AiInputError":
      return new ApiError(400, "AI_VALIDATION_FAILED", error.message)
    case "AiOrganizationForbiddenError":
      return new ApiError(403, "AI_ORGANIZATION_FORBIDDEN", error.message)
    case "AiOutputValidationError":
      return new ApiError(502, "AI_OUTPUT_VALIDATION_FAILED", error.message)
    case "AiProviderError":
      return new ApiError(502, "AI_PROVIDER_FAILED", error.message)
    case "AiRepositoryError":
      return new ApiError(500, "AI_REPOSITORY_FAILED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
