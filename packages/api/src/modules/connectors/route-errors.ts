import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { ConnectorsApiServiceError } from "./errors.js"
import type { ConnectorsApiServiceEffect } from "./service.js"

export function runConnectorsRouteEffect<T>(effect: ConnectorsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toConnectorsApiError))
}

export function toConnectorsApiError(error: ConnectorsApiServiceError): ApiError {
  switch (error._tag) {
    case "ConnectorsAuditRecordError":
      return new ApiError(500, "CONNECTOR_AUDIT_RECORD_FAILED", error.message)
    case "ConnectorsConflictError":
      return new ApiError(409, "CONNECTOR_CONFLICT", error.message)
    case "ConnectorsInputError":
      return new ApiError(400, "CONNECTOR_VALIDATION_FAILED", error.message)
    case "ConnectorsNotFoundError":
      return new ApiError(404, "CONNECTOR_RESOURCE_NOT_FOUND", error.message)
    case "ConnectorsOrganizationForbiddenError":
      return new ApiError(403, "CONNECTOR_ORGANIZATION_FORBIDDEN", error.message)
    case "ConnectorsProviderError":
      return new ApiError(502, "CONNECTOR_PROVIDER_FAILED", error.message)
    case "ConnectorsRepositoryError":
      return new ApiError(500, "CONNECTOR_REPOSITORY_FAILED", error.message)
    case "ConnectorsStateError":
      return new ApiError(409, "CONNECTOR_INVALID_STATE", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
