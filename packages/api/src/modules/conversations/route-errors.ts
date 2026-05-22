import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { ApiError } from "../../errors.js"

import type { ConversationsApiServiceError } from "./errors.js"
import type { ConversationsApiServiceEffect } from "./service.js"

export function runConversationsRouteEffect<T>(
  effect: ConversationsApiServiceEffect<T>
): Promise<T> {
  return runPromiseEffectOrThrow(Effect.mapError(effect, toConversationsApiError))
}

export function toConversationsApiError(error: ConversationsApiServiceError): ApiError {
  switch (error._tag) {
    case "ChatAuditRecordError":
      return new ApiError(500, "CHAT_AUDIT_FAILED", error.message)
    case "ChatConfigurationError":
      return new ApiError(500, "CHAT_CONFIGURATION_FAILED", error.message)
    case "ChatInputError":
      return new ApiError(400, "CHAT_VALIDATION_FAILED", error.message)
    case "ChatInvalidStateError":
      return new ApiError(409, "CHAT_INVALID_STATE", error.message)
    case "ChatNotFoundError":
      return new ApiError(404, "CHAT_RESOURCE_NOT_FOUND", error.message)
    case "ChatRepositoryError":
      return new ApiError(500, "CHAT_REPOSITORY_FAILED", error.message)
    case "ChatSdkError":
      return new ApiError(500, "CHAT_SDK_FAILED", error.message)
    case "ConversationOrganizationRequiredError":
      return new ApiError(403, "CHAT_ORGANIZATION_REQUIRED", error.message)
  }

  const exhaustive: never = error

  return exhaustive
}
