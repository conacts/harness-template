import { conversation, conversationMessage } from "../../schema/index.js"
import {
  type ConversationInsert,
  type ConversationMessageInsert,
  buildConversation,
  buildConversationMessage,
} from "../factories/index.js"
import type { EntityRef, TestDatabase } from "./types.js"

export class ConversationBuilder {
  private constructor(private readonly value: Partial<ConversationInsert>) {}

  static create(overrides: Partial<ConversationInsert> = {}): ConversationBuilder {
    return new ConversationBuilder({
      ...overrides,
    })
  }

  with(overrides: Partial<ConversationInsert>): ConversationBuilder {
    return new ConversationBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): ConversationBuilder {
    return this.with({ id })
  }

  forOrganization(organizationRef: EntityRef): ConversationBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  forWorkspace(workspaceRef: EntityRef): ConversationBuilder {
    return this.with({ workspaceId: resolveEntityId(workspaceRef) })
  }

  ownedBy(userRef: EntityRef): ConversationBuilder {
    const ownerUserId = resolveEntityId(userRef)

    return this.with({
      createdByActorId: ownerUserId,
      createdByActorType: "user",
      ownerUserId,
    })
  }

  title(title: string): ConversationBuilder {
    return this.with({ title })
  }

  sharedWithOrganization(): ConversationBuilder {
    return this.with({ visibility: "organization" })
  }

  forkedFrom(conversationRef: EntityRef): ConversationBuilder {
    return this.with({ forkedFromConversationId: resolveEntityId(conversationRef) })
  }

  archived(at = new Date("2026-01-01T00:00:00.000Z")): ConversationBuilder {
    return this.with({
      archivedAt: at,
      status: "archived",
    })
  }

  build(): ConversationInsert {
    assertConversationValue(this.value)

    return buildConversation(this.value)
  }

  async insert(database: TestDatabase): Promise<ConversationInsert> {
    const value = this.build()

    await database.insert(conversation).values(value)

    return value
  }
}

export class ConversationMessageBuilder {
  private constructor(private readonly value: Partial<ConversationMessageInsert>) {}

  static create(overrides: Partial<ConversationMessageInsert> = {}): ConversationMessageBuilder {
    return new ConversationMessageBuilder({
      ...overrides,
    })
  }

  with(overrides: Partial<ConversationMessageInsert>): ConversationMessageBuilder {
    return new ConversationMessageBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): ConversationMessageBuilder {
    return this.with({ id })
  }

  forConversation(conversationRef: EntityRef): ConversationMessageBuilder {
    return this.with({ conversationId: resolveEntityId(conversationRef) })
  }

  forOrganization(organizationRef: EntityRef): ConversationMessageBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  forWorkspace(workspaceRef: EntityRef): ConversationMessageBuilder {
    return this.with({ workspaceId: resolveEntityId(workspaceRef) })
  }

  createdByUser(userRef: EntityRef): ConversationMessageBuilder {
    return this.with({
      createdByActorId: resolveEntityId(userRef),
      createdByActorType: "user",
      role: "user",
      source: "human",
    })
  }

  assistant(input: { readonly aiGenerationId: string }): ConversationMessageBuilder {
    return this.with({
      aiGenerationId: input.aiGenerationId,
      createdByActorType: "agent",
      role: "assistant",
      source: "ai",
    })
  }

  parts(partsJson: ConversationMessageInsert["partsJson"]): ConversationMessageBuilder {
    return this.with({ partsJson })
  }

  build(): ConversationMessageInsert {
    assertConversationMessageValue(this.value)

    return buildConversationMessage(this.value)
  }

  async insert(database: TestDatabase): Promise<ConversationMessageInsert> {
    const value = this.build()

    await database.insert(conversationMessage).values(value)

    return value
  }
}

export function conversationBuilder(
  overrides: Partial<ConversationInsert> = {}
): ConversationBuilder {
  return ConversationBuilder.create(overrides)
}

export function conversationMessageBuilder(
  overrides: Partial<ConversationMessageInsert> = {}
): ConversationMessageBuilder {
  return ConversationMessageBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertConversationValue(
  value: Partial<ConversationInsert>
): asserts value is Pick<ConversationInsert, "organizationId" | "ownerUserId"> &
  Partial<Omit<ConversationInsert, "organizationId" | "ownerUserId">> {
  const missing = [
    value.organizationId ? undefined : "organizationId",
    value.ownerUserId ? undefined : "ownerUserId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`conversationBuilder requires ${missing.join(", ")} before build().`)
  }
}

function assertConversationMessageValue(
  value: Partial<ConversationMessageInsert>
): asserts value is Pick<ConversationMessageInsert, "conversationId" | "organizationId"> &
  Partial<Omit<ConversationMessageInsert, "conversationId" | "organizationId">> {
  const missing = [
    value.conversationId ? undefined : "conversationId",
    value.organizationId ? undefined : "organizationId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`conversationMessageBuilder requires ${missing.join(", ")} before build().`)
  }
}
