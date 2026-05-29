import { Schema } from "effect"

import type { AccessError } from "@repo/access"

export class ChatConfigurationError extends Schema.TaggedErrorClass<ChatConfigurationError>()(
  "ChatConfigurationError",
  {
    message: Schema.String,
    setting: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly setting: string; readonly reason: string }) {
    super({
      ...args,
      message: `Invalid chat configuration for ${args.setting}: ${args.reason}.`,
    })
  }
}

export class ChatSdkError extends Schema.TaggedErrorClass<ChatSdkError>()("ChatSdkError", {
  operation: Schema.String,
  cause: Schema.Defect,
  message: Schema.String,
}) {
  constructor(args: { readonly operation: string; readonly cause: unknown }) {
    super({
      ...args,
      message: `Chat SDK operation ${args.operation} failed.`,
    })
  }
}

export class ChatAuditRecordError extends Schema.TaggedErrorClass<ChatAuditRecordError>()(
  "ChatAuditRecordError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Chat audit event recording failed.",
    })
  }
}

export class ChatInputError extends Schema.TaggedErrorClass<ChatInputError>()("ChatInputError", {
  field: Schema.String,
  message: Schema.String,
}) {}

export class ChatInvalidStateError extends Schema.TaggedErrorClass<ChatInvalidStateError>()(
  "ChatInvalidStateError",
  {
    currentStatus: Schema.String,
    expectedStatus: Schema.String,
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.Literals(["chat", "chat_stream"]),
    transition: Schema.String,
  }
) {
  constructor(args: {
    readonly currentStatus: string
    readonly expectedStatus: string
    readonly resourceId: string
    readonly resourceType: "chat" | "chat_stream"
    readonly transition: string
  }) {
    super({
      ...args,
      message: `Cannot ${args.transition} ${args.resourceType} ${args.resourceId} from ${args.currentStatus}; expected ${args.expectedStatus}.`,
    })
  }
}

export class ChatNotFoundError extends Schema.TaggedErrorClass<ChatNotFoundError>()(
  "ChatNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.Literals(["chat", "chat_message", "chat_stream"]),
  }
) {
  constructor(args: {
    readonly resourceId: string
    readonly resourceType: "chat" | "chat_message" | "chat_stream"
  }) {
    super({
      ...args,
      message: `Chat ${args.resourceType} was not found.`,
    })
  }
}

export class ChatLinkedResourceNotFoundError extends Schema.TaggedErrorClass<ChatLinkedResourceNotFoundError>()(
  "ChatLinkedResourceNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceId: string; readonly resourceType: string }) {
    super({
      ...args,
      message: `Linked chat resource ${args.resourceType} was not found.`,
    })
  }
}

export class ChatLinkedResourceValidationError extends Schema.TaggedErrorClass<ChatLinkedResourceValidationError>()(
  "ChatLinkedResourceValidationError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly resourceId: string
    readonly resourceType: string
  }) {
    super({
      ...args,
      message: `Linked chat resource validation failed for ${args.resourceType}.`,
    })
  }
}

export class ChatRepositoryError extends Schema.TaggedErrorClass<ChatRepositoryError>()(
  "ChatRepositoryError",
  {
    operation: Schema.String,
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly operation: string; readonly cause: unknown }) {
    super({
      ...args,
      message: `Chat repository operation ${args.operation} failed.`,
    })
  }
}

export type ChatServiceError =
  | AccessError
  | ChatAuditRecordError
  | ChatConfigurationError
  | ChatInputError
  | ChatInvalidStateError
  | ChatLinkedResourceNotFoundError
  | ChatLinkedResourceValidationError
  | ChatNotFoundError
  | ChatRepositoryError
  | ChatSdkError
