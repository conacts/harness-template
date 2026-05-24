import type {
  ChatMessageRole,
  ChatMessageSource,
  ChatMessageParts,
  ChatVisibility,
} from "../../chat.js"
import type { CreateChatMessageRecordInput, CreateChatRecordInput } from "../../repository/index.js"
import {
  buildCreateChatMessageRecordInput,
  buildCreateChatRecordInput,
} from "../factories/index.js"

export class ChatRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateChatRecordInput>) {}

  static create(overrides: Partial<CreateChatRecordInput> = {}): ChatRecordInputBuilder {
    return new ChatRecordInputBuilder(buildCreateChatRecordInput(overrides))
  }

  with(overrides: Partial<CreateChatRecordInput>): ChatRecordInputBuilder {
    return new ChatRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): ChatRecordInputBuilder {
    return this.with({ id })
  }

  forOrganization(organizationId: string): ChatRecordInputBuilder {
    return this.with({ organizationId })
  }

  forWorkspace(workspaceId: string | null): ChatRecordInputBuilder {
    return this.with({ workspaceId })
  }

  ownedBy(ownerUserId: string): ChatRecordInputBuilder {
    return this.with({
      createdByActor: {
        id: ownerUserId,
        type: "user",
      },
      ownerUserId,
    })
  }

  title(title: string): ChatRecordInputBuilder {
    return this.with({ title })
  }

  visibility(visibility: ChatVisibility): ChatRecordInputBuilder {
    return this.with({ visibility })
  }

  build(): CreateChatRecordInput {
    return buildCreateChatRecordInput(this.value)
  }
}

export class ChatMessageRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateChatMessageRecordInput>) {}

  static create(
    overrides: Partial<CreateChatMessageRecordInput> = {}
  ): ChatMessageRecordInputBuilder {
    return new ChatMessageRecordInputBuilder(buildCreateChatMessageRecordInput(overrides))
  }

  with(overrides: Partial<CreateChatMessageRecordInput>): ChatMessageRecordInputBuilder {
    return new ChatMessageRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forChat(chatId: string): ChatMessageRecordInputBuilder {
    return this.with({ chatId })
  }

  forOrganization(organizationId: string): ChatMessageRecordInputBuilder {
    return this.with({ organizationId })
  }

  forWorkspace(workspaceId: string | null): ChatMessageRecordInputBuilder {
    return this.with({ workspaceId })
  }

  createdByUser(userId: string): ChatMessageRecordInputBuilder {
    return this.with({
      createdByActor: {
        id: userId,
        type: "user",
      },
      role: "user",
      source: "human",
    })
  }

  assistant(input: { readonly aiGenerationId: string }): ChatMessageRecordInputBuilder {
    return this.with({
      aiGenerationId: input.aiGenerationId,
      createdByActor: {
        type: "agent",
      },
      role: "assistant",
      source: "ai",
    })
  }

  parts(parts: ChatMessageParts): ChatMessageRecordInputBuilder {
    return this.with({ parts })
  }

  role(role: ChatMessageRole, source: ChatMessageSource): ChatMessageRecordInputBuilder {
    return this.with({ role, source })
  }

  build(): CreateChatMessageRecordInput {
    return buildCreateChatMessageRecordInput(this.value)
  }
}

export function chatRecordInputBuilder(
  overrides: Partial<CreateChatRecordInput> = {}
): ChatRecordInputBuilder {
  return ChatRecordInputBuilder.create(overrides)
}

export function chatMessageRecordInputBuilder(
  overrides: Partial<CreateChatMessageRecordInput> = {}
): ChatMessageRecordInputBuilder {
  return ChatMessageRecordInputBuilder.create(overrides)
}
