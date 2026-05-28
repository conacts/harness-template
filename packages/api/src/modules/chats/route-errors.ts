import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { ChatsApiServiceError } from "./errors.js"
import type { ChatsApiServiceEffect } from "./service.js"

export function runChatsRouteEffect<T>(effect: ChatsApiServiceEffect<T>): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toChatsApiError))
}

export function toChatsApiError(error: ChatsApiServiceError): ApiError {
  switch (error._tag) {
    case "AccessDeniedError":
      return new ApiError(403, "CHAT_ACCESS_DENIED", error.safeSummary)
    case "AccessInputError":
      return new ApiError(400, "CHAT_ACCESS_INVALID", error.message)
    case "AccessReaderError":
      return new ApiError(500, "CHAT_ACCESS_READER_FAILED", error.message)
    case "ChatAuditRecordError":
      return new ApiError(500, "CHAT_AUDIT_FAILED", error.message)
    case "ChatConfigurationError":
      return new ApiError(500, "CHAT_CONFIGURATION_FAILED", error.message)
    case "ChatInputError":
      return new ApiError(400, "CHAT_VALIDATION_FAILED", error.message)
    case "ChatInvalidStateError":
      return new ApiError(409, "CHAT_INVALID_STATE", error.message)
    case "ChatLinkedResourceNotFoundError":
      return new ApiError(404, "CHAT_LINKED_RESOURCE_NOT_FOUND", error.message)
    case "ChatLinkedResourceValidationError":
      return new ApiError(500, "CHAT_LINKED_RESOURCE_VALIDATION_FAILED", error.message)
    case "ChatNotFoundError":
      return new ApiError(404, "CHAT_RESOURCE_NOT_FOUND", error.message)
    case "ChatRepositoryError":
      return new ApiError(500, "CHAT_REPOSITORY_FAILED", error.message)
    case "ChatSdkError":
      return new ApiError(500, "CHAT_SDK_FAILED", error.message)
    case "ChatOrganizationRequiredError":
      return new ApiError(403, "CHAT_ORGANIZATION_REQUIRED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
