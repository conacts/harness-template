import { chat, chatMessage } from "../../schema/index.js"
import {
  type ChatInsert,
  type ChatMessageInsert,
  buildChat,
  buildChatMessage,
} from "../factories/index.js"
import type { EntityRef, TestDatabase } from "./types.js"

export class ChatBuilder {
  private constructor(private readonly value: Partial<ChatInsert>) {}

  static create(overrides: Partial<ChatInsert> = {}): ChatBuilder {
    return new ChatBuilder({
      ...overrides,
    })
  }

  with(overrides: Partial<ChatInsert>): ChatBuilder {
    return new ChatBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): ChatBuilder {
    return this.with({ id })
  }

  forOrganization(organizationRef: EntityRef): ChatBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  forWorkspace(workspaceRef: EntityRef): ChatBuilder {
    return this.with({ workspaceId: resolveEntityId(workspaceRef) })
  }

  ownedBy(userRef: EntityRef): ChatBuilder {
    const ownerUserId = resolveEntityId(userRef)

    return this.with({
      createdByActorId: ownerUserId,
      createdByActorType: "user",
      ownerUserId,
    })
  }

  title(title: string): ChatBuilder {
    return this.with({ title })
  }

  sharedWithOrganization(): ChatBuilder {
    return this.with({ visibility: "organization" })
  }

  forkedFrom(chatRef: EntityRef): ChatBuilder {
    return this.with({ forkedFromChatId: resolveEntityId(chatRef) })
  }

  archived(at = new Date("2026-01-01T00:00:00.000Z")): ChatBuilder {
    return this.with({
      archivedAt: at,
      status: "archived",
    })
  }

  build(): ChatInsert {
    assertChatValue(this.value)

    return buildChat(this.value)
  }

  async insert(database: TestDatabase): Promise<ChatInsert> {
    const value = this.build()

    await database.insert(chat).values(value)

    return value
  }
}

export class ChatMessageBuilder {
  private constructor(private readonly value: Partial<ChatMessageInsert>) {}

  static create(overrides: Partial<ChatMessageInsert> = {}): ChatMessageBuilder {
    return new ChatMessageBuilder({
      ...overrides,
    })
  }

  with(overrides: Partial<ChatMessageInsert>): ChatMessageBuilder {
    return new ChatMessageBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): ChatMessageBuilder {
    return this.with({ id })
  }

  forChat(chatRef: EntityRef): ChatMessageBuilder {
    return this.with({ chatId: resolveEntityId(chatRef) })
  }

  forOrganization(organizationRef: EntityRef): ChatMessageBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  forWorkspace(workspaceRef: EntityRef): ChatMessageBuilder {
    return this.with({ workspaceId: resolveEntityId(workspaceRef) })
  }

  createdByUser(userRef: EntityRef): ChatMessageBuilder {
    return this.with({
      createdByActorId: resolveEntityId(userRef),
      createdByActorType: "user",
      role: "user",
      source: "human",
    })
  }

  assistant(input: { readonly aiGenerationId: string }): ChatMessageBuilder {
    return this.with({
      aiGenerationId: input.aiGenerationId,
      createdByActorType: "agent",
      role: "assistant",
      source: "ai",
    })
  }

  parts(partsJson: ChatMessageInsert["partsJson"]): ChatMessageBuilder {
    return this.with({ partsJson })
  }

  build(): ChatMessageInsert {
    assertChatMessageValue(this.value)

    return buildChatMessage(this.value)
  }

  async insert(database: TestDatabase): Promise<ChatMessageInsert> {
    const value = this.build()

    await database.insert(chatMessage).values(value)

    return value
  }
}

export function chatBuilder(overrides: Partial<ChatInsert> = {}): ChatBuilder {
  return ChatBuilder.create(overrides)
}

export function chatMessageBuilder(overrides: Partial<ChatMessageInsert> = {}): ChatMessageBuilder {
  return ChatMessageBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertChatValue(
  value: Partial<ChatInsert>
): asserts value is Pick<ChatInsert, "organizationId" | "ownerUserId"> &
  Partial<Omit<ChatInsert, "organizationId" | "ownerUserId">> {
  const missing = [
    value.organizationId !== undefined && value.organizationId.length > 0
      ? undefined
      : "organizationId",
    value.ownerUserId !== undefined && value.ownerUserId.length > 0 ? undefined : "ownerUserId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`chatBuilder requires ${missing.join(", ")} before build().`)
  }
}

function assertChatMessageValue(
  value: Partial<ChatMessageInsert>
): asserts value is Pick<ChatMessageInsert, "chatId" | "organizationId"> &
  Partial<Omit<ChatMessageInsert, "chatId" | "organizationId">> {
  const missing = [
    value.chatId !== undefined && value.chatId.length > 0 ? undefined : "chatId",
    value.organizationId !== undefined && value.organizationId.length > 0
      ? undefined
      : "organizationId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`chatMessageBuilder requires ${missing.join(", ")} before build().`)
  }
}
