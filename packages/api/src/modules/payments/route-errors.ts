import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { PaymentsApiServiceError } from "./errors.js"
import type { PaymentsApiServiceEffect } from "./service.js"

export function runPaymentsRouteEffect<T>(effect: PaymentsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toPaymentsApiError))
}

function toPaymentsApiError(error: PaymentsApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "PAYMENTS_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "PAYMENTS_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "PAYMENTS_ACCESS_READER_FAILED", error.message)
    case "PaymentsAuditRecordError":
      return new ApiError(500, "PAYMENTS_AUDIT_RECORD_FAILED", error.message)
    case "PaymentsInputError":
      return new ApiError(400, "PAYMENTS_VALIDATION_FAILED", error.message)
    case "PaymentsLinkMismatchError":
      return new ApiError(409, "PAYMENTS_LINK_MISMATCH", error.message)
    case "PaymentsNotFoundError":
      return new ApiError(404, "PAYMENTS_RESOURCE_NOT_FOUND", error.message)
    case "PaymentsProviderError":
      return new ApiError(500, "PAYMENTS_PROVIDER_FAILED", error.message)
    case "PaymentsOrganizationForbiddenError":
      return new ApiError(403, "PAYMENTS_ORGANIZATION_FORBIDDEN", error.message)
    case "PaymentsRepositoryError":
      return new ApiError(500, "PAYMENTS_REPOSITORY_FAILED", error.message)
    case "PaymentsStateError":
      return new ApiError(409, "PAYMENTS_INVALID_STATE", error.message)
    case "PaymentsWebhookVerificationError":
      return new ApiError(400, "PAYMENTS_WEBHOOK_INVALID", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
