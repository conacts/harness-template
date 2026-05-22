import { Schema } from "effect"

import type { ChatServiceError } from "@repo/chat"

export class ConversationOrganizationRequiredError extends Schema.TaggedErrorClass<ConversationOrganizationRequiredError>()(
  "ConversationOrganizationRequiredError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "Conversation routes require an organization-scoped API key.",
    })
  }
}

export type ConversationsApiServiceError = ConversationOrganizationRequiredError | ChatServiceError
