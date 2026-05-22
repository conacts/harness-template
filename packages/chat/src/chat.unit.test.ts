import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"

import {
  chatMessagePartsSchema,
  chatRecordSchema,
  chatStreamIdPrefix,
  createChatInputSchema,
  createChatStreamId,
  forkChatInputSchema,
  recordChatMessageCitationInputSchema,
} from "./chat.js"

describe("chat domain types", () => {
  it.effect("decodes organization-visible forked chats", () =>
    Effect.sync(() => {
      const createdAt = new Date("2026-01-01T00:00:00.000Z")
      const record = Schema.decodeUnknownSync(chatRecordSchema)({
        archivedAt: null,
        createdAt,
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        forkedFromChatId: "chat_source",
        id: "chat_1",
        organizationId: "org_1",
        origin: "user",
        ownerUserId: "user_1",
        status: "active",
        title: "Control review",
        updatedAt: createdAt,
        visibility: "organization",
        workspaceId: "workspace_1",
      })

      assert.deepStrictEqual(record, {
        archivedAt: null,
        createdAt,
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        forkedFromChatId: "chat_source",
        id: "chat_1",
        organizationId: "org_1",
        origin: "user",
        ownerUserId: "user_1",
        status: "active",
        title: "Control review",
        updatedAt: createdAt,
        visibility: "organization",
        workspaceId: "workspace_1",
      })
    })
  )

  it.effect("accepts nested AI SDK style message parts", () =>
    Effect.sync(() => {
      const parts = Schema.decodeUnknownSync(chatMessagePartsSchema)([
        {
          text: "Generate cited answers.",
          type: "text",
        },
        {
          input: {
            documentId: "doc_1",
          },
          state: "input-available",
          toolCallId: "tool_call_1",
          type: "tool-documents_parse",
        },
      ])

      assert.deepStrictEqual(parts, [
        {
          text: "Generate cited answers.",
          type: "text",
        },
        {
          input: {
            documentId: "doc_1",
          },
          state: "input-available",
          toolCallId: "tool_call_1",
          type: "tool-documents_parse",
        },
      ])
    })
  )

  it.effect("rejects empty message part arrays", () =>
    Effect.sync(() => {
      assert.throws(() => Schema.decodeUnknownSync(chatMessagePartsSchema)([]))
    })
  )

  it.effect("decodes create chat inputs with explicit ownership", () =>
    Effect.sync(() => {
      const input = Schema.decodeUnknownSync(createChatInputSchema)({
        actor: {
          id: "user_1",
          type: "user",
        },
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "private",
      })

      assert.deepStrictEqual(input, {
        actor: {
          id: "user_1",
          type: "user",
        },
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "private",
      })
    })
  )

  it.effect("decodes fork inputs as a first-class operation", () =>
    Effect.sync(() => {
      const input = Schema.decodeUnknownSync(forkChatInputSchema)({
        actor: {
          id: "user_2",
          type: "user",
        },
        organizationId: "org_1",
        ownerUserId: "user_2",
        sourceChatId: "chat_source",
        visibility: "private",
      })

      assert.deepStrictEqual(input, {
        actor: {
          id: "user_2",
          type: "user",
        },
        organizationId: "org_1",
        ownerUserId: "user_2",
        sourceChatId: "chat_source",
        visibility: "private",
      })
    })
  )

  it.effect("rejects negative citation part indexes", () =>
    Effect.sync(() => {
      assert.throws(() =>
        Schema.decodeUnknownSync(recordChatMessageCitationInputSchema)({
          chatId: "chat_1",
          chatMessageId: "chatmsg_1",
          organizationId: "org_1",
          partIndex: -1,
          resourceId: "doc_1",
          resourceType: "document",
        })
      )
    })
  )

  it.effect("creates prefixed stream ids", () =>
    Effect.sync(() => {
      assert.ok(createChatStreamId().startsWith(chatStreamIdPrefix))
    })
  )
})
