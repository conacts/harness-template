import { describe, expect, it } from "vitest"

import {
  buildChatMessageAttachmentRecord,
  buildChatMessageCitationRecord,
  buildChatMessageRecord,
  buildChatParticipantRecord,
  buildChatRecord,
  buildChatStreamRecord,
  chatMessageRecordInputBuilder,
  chatRecordInputBuilder,
} from "./index.js"

describe("durable chat testing helpers", () => {
  it("builds a related durable chat transcript graph", () => {
    const chat = buildChatRecord(
      chatRecordInputBuilder()
        .forOrganization("org_demo")
        .forWorkspace("workspace_demo")
        .ownedBy("user_demo")
        .title("Demo transcript")
        .build()
    )
    const message = buildChatMessageRecord(
      chatMessageRecordInputBuilder()
        .forChat(chat.id)
        .forOrganization(chat.organizationId)
        .forWorkspace(chat.workspaceId)
        .createdByUser(chat.ownerUserId)
        .parts([{ text: "Summarize the evidence.", type: "text" }])
        .build()
    )
    const participant = buildChatParticipantRecord({
      chatId: chat.id,
      organizationId: chat.organizationId,
      userId: chat.ownerUserId,
      workspaceId: chat.workspaceId,
    })
    const attachment = buildChatMessageAttachmentRecord({
      chatId: chat.id,
      chatMessageId: message.id,
      organizationId: chat.organizationId,
      workspaceId: chat.workspaceId,
    })
    const citation = buildChatMessageCitationRecord({
      chatId: chat.id,
      chatMessageId: message.id,
      organizationId: chat.organizationId,
      workspaceId: chat.workspaceId,
    })
    const stream = buildChatStreamRecord({
      chatId: chat.id,
      organizationId: chat.organizationId,
      workspaceId: chat.workspaceId,
    })

    expect(chat.ownerUserId).toBe("user_demo")
    expect(message.chatId).toBe(chat.id)
    expect(participant.chatId).toBe(chat.id)
    expect(attachment.chatMessageId).toBe(message.id)
    expect(citation.partIndex).toBe(0)
    expect(stream.status).toBe("streaming")
  })
})
