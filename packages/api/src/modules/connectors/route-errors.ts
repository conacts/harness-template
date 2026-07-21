import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError, type ApiErrorCode } from "../../errors.js"

import type { ConnectorsApiServiceError } from "./errors.js"
import type { ConnectorsApiServiceEffect } from "./service.js"

export function runConnectorsRouteEffect<T>(effect: ConnectorsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toConnectorsApiError))
}

export function toConnectorsApiError(error: ConnectorsApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "API_KEY_FORBIDDEN", "API key is missing required permissions.")
    case "AccessInputError":
      return new ApiError(400, "CONNECTOR_VALIDATION_FAILED", error.message)
    case "AccessReaderError":
      return new ApiError(500, "CONNECTOR_REPOSITORY_FAILED", error.message)
    case "ConnectorsAuditRecordError":
      return new ApiError(500, "CONNECTOR_AUDIT_RECORD_FAILED", error.message)
    case "ConnectorsConflictError":
      return new ApiError(409, "CONNECTOR_CONFLICT", error.message)
    case "ConnectorsInputError":
      return new ApiError(400, "CONNECTOR_VALIDATION_FAILED", error.message)
    case "ConnectorsMaterializationError":
      return toConnectorMaterializationApiError(error)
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

function toConnectorMaterializationApiError(
  error: Extract<ConnectorsApiServiceError, { readonly _tag: "ConnectorsMaterializationError" }>
): ApiError {
  if (
    hasErrorTag(error.cause, "DocumentsInputError") ||
    hasErrorTag(error.cause, "AccessInputError")
  ) {
    return createConnectorMaterializationApiError(
      400,
      "CONNECTOR_MATERIALIZATION_FAILED",
      getCauseMessage(error.cause, error.message),
      error
    )
  }

  if (hasErrorTag(error.cause, "AccessDeniedError")) {
    return createConnectorMaterializationApiError(
      403,
      "CONNECTOR_MATERIALIZATION_FORBIDDEN",
      getCauseMessage(error.cause, error.message),
      error
    )
  }

  if (hasErrorTag(error.cause, "DocumentsNotFoundError")) {
    return createConnectorMaterializationApiError(
      404,
      "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND",
      getCauseMessage(error.cause, error.message),
      error
    )
  }

  return createConnectorMaterializationApiError(
    500,
    "CONNECTOR_MATERIALIZATION_FAILED",
    error.message,
    error
  )
}

function createConnectorMaterializationApiError(
  status: 400 | 403 | 404 | 500,
  code: Extract<
    ApiErrorCode,
    | "CONNECTOR_MATERIALIZATION_FAILED"
    | "CONNECTOR_MATERIALIZATION_FORBIDDEN"
    | "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND"
  >,
  message: string,
  error: Extract<ConnectorsApiServiceError, { readonly _tag: "ConnectorsMaterializationError" }>
): ApiError {
  return new ApiError(status, code, message, {
    details:
      error.storageObjectId === null
        ? undefined
        : {
            storageObjectId: error.storageObjectId,
          },
  })
}

function hasErrorTag(cause: unknown, tag: string): boolean {
  return typeof cause === "object" && cause !== null && "_tag" in cause && cause._tag === tag
}

function getCauseMessage(cause: unknown, fallback: string): string {
  if (typeof cause === "object" && cause !== null && "message" in cause) {
    const message = cause.message

    if (typeof message === "string" && message.trim().length > 0) {
      return message
    }
  }

  return fallback
}
