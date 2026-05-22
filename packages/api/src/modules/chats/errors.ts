import { Schema } from "effect"

import type { ChatServiceError } from "@repo/chat"

export class ChatOrganizationRequiredError extends Schema.TaggedErrorClass<ChatOrganizationRequiredError>()(
  "ChatOrganizationRequiredError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "Chat routes require an organization-scoped API key.",
    })
  }
}

export type ChatsApiServiceError = ChatOrganizationRequiredError | ChatServiceError
