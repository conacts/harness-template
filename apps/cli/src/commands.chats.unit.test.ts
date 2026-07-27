import { parseOptionalJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

import {
  runChatArchive,
  runChatCitationRecord,
  runChatCreate,
  runChatGet,
  runChatList,
  runChatMessageList,
  runChatMessagePost,
  runChatParticipantAdd,
  runChatResourceAttach,
  runChatStreamCancel,
  runChatStreamComplete,
  runChatStreamFail,
  runChatStreamStart,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const actor = {
  id: "key_123",
  type: "api_key",
}

const chatResponse = {
  archivedAt: null,
  createdAt: "2026-05-21T00:00:00.000Z",
  createdByActor: actor,
  forkedFromChatId: null,
  id: "chat_123",
  organizationId: "org_123",
  origin: "user",
  ownerUserId: "user_123",
  status: "active",
  title: "Questionnaire intake",
  updatedAt: "2026-05-21T00:00:00.000Z",
  visibility: "organization",
  workspaceId: "workspace_123",
}

const messageResponse = {
  agentRunId: null,
  aiGenerationId: null,
  chatId: "chat_123",
  createdAt: "2026-05-21T00:00:00.000Z",
  createdByActor: actor,
  id: "chatmsg_123",
  metadata: {
    channel: "cli",
  },
  organizationId: "org_123",
  parts: [
    {
      text: "Summarize this.",
      type: "text",
    },
  ],
  role: "user",
  source: "human",
  workspaceId: "workspace_123",
}

const participantResponse = {
  agentProfileId: null,
  chatId: "chat_123",
  displayName: "Test User",
  id: "chatpart_123",
  joinedAt: "2026-05-21T00:00:00.000Z",
  leftAt: null,
  organizationId: "org_123",
  participantType: "user",
  userId: "user_123",
  workspaceId: "workspace_123",
}

const attachmentResponse = {
  chatId: "chat_123",
  chatMessageId: "chatmsg_123",
  createdAt: "2026-05-21T00:00:00.000Z",
  id: "chatatt_123",
  label: "Policy",
  metadata: {
    source: "cli",
  },
  organizationId: "org_123",
  resourceId: "doc_123",
  resourceType: "document",
  storageObjectId: "obj_123",
  workspaceId: "workspace_123",
}

const citationResponse = {
  chatId: "chat_123",
  chatMessageId: "chatmsg_123",
  createdAt: "2026-05-21T00:00:00.000Z",
  documentChunkId: "docchunk_123",
  documentId: "doc_123",
  documentSourceSpanId: "docspan_123",
  id: "chatcite_123",
  metadata: {
    confidence: "high",
  },
  organizationId: "org_123",
  partIndex: 0,
  quoteHash: "sha256:quote",
  resourceId: "docchunk_123",
  resourceType: "document_chunk",
  workspaceId: "workspace_123",
}

const streamResponse = {
  agentRunId: null,
  aiGenerationId: "aigen_123",
  canceledAt: null,
  chatId: "chat_123",
  completedAt: null,
  createdAt: "2026-05-21T00:00:00.000Z",
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  id: "chatstream_123",
  organizationId: "org_123",
  responseMessageId: null,
  startedAt: "2026-05-21T00:00:00.000Z",
  status: "streaming",
  updatedAt: "2026-05-21T00:00:00.000Z",
  workspaceId: "workspace_123",
}

describe("chat CLI command handlers", () => {
  it("creates, lists, and reads chats through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers)

      expect(headers.get("x-api-key")).toBe("test-key")
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (init?.method === "POST") {
        return Response.json(chatResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).includes("/chats?")) {
        return Response.json({
          chats: [chatResponse],
          total: 1,
        })
      }

      return Response.json(chatResponse)
    }

    await expect(
      runChatCreate({
        apiKey: "test-key",
        env,
        fetch,
        ownerUserId: "user_123",
        title: "Questionnaire intake",
        visibility: "organization",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats create",
      ok: true,
      status: 201,
    })
    await expect(
      runChatList({
        apiKey: "test-key",
        env,
        fetch,
        limit: 50,
        ownerUserId: "user_123",
        status: "active",
        visibility: "organization",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats list",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runChatGet({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        fetch,
      })
    ).resolves.toMatchObject({
      command: "chats get",
      data: {
        id: "chat_123",
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          forkedFromChatId: undefined,
          origin: undefined,
          ownerUserId: "user_123",
          title: "Questionnaire intake",
          visibility: "organization",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/chats",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/chats?limit=50&ownerUserId=user_123&status=active&visibility=organization&workspaceId=workspace_123",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/chats/chat_123",
      },
    ])
  })

  it("exposes chat transcript mutation commands through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (readFetchInputUrl(input).endsWith("/participants")) {
        return Response.json(participantResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).endsWith("/messages") && init?.method === "POST") {
        return Response.json(messageResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).endsWith("/messages")) {
        return Response.json({
          messages: [messageResponse],
          total: 1,
        })
      }

      if (readFetchInputUrl(input).endsWith("/attachments")) {
        return Response.json(attachmentResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).endsWith("/citations")) {
        return Response.json(citationResponse, {
          status: 201,
        })
      }

      return Response.json(chatResponse)
    }

    await expect(
      runChatArchive({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        fetch,
      })
    ).resolves.toMatchObject({
      command: "chats archive",
      ok: true,
    })
    await expect(
      runChatParticipantAdd({
        apiKey: "test-key",
        chatId: "chat_123",
        displayName: "Test User",
        env,
        fetch,
        participantType: "user",
        userId: "user_123",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats add-participant",
      ok: true,
      status: 201,
    })
    await expect(
      runChatMessagePost({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        fetch,
        metadata: {
          channel: "cli",
        },
        parts: [
          {
            text: "Summarize this.",
            type: "text",
          },
        ],
        role: "user",
        source: "human",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats post-message",
      ok: true,
      status: 201,
    })
    await expect(
      runChatMessageList({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        fetch,
      })
    ).resolves.toMatchObject({
      command: "chats list-messages",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runChatResourceAttach({
        apiKey: "test-key",
        chatId: "chat_123",
        chatMessageId: "chatmsg_123",
        env,
        fetch,
        label: "Policy",
        metadata: {
          source: "cli",
        },
        resourceId: "doc_123",
        resourceType: "document",
        storageObjectId: "obj_123",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats attach-resource",
      ok: true,
      status: 201,
    })
    await expect(
      runChatCitationRecord({
        apiKey: "test-key",
        chatId: "chat_123",
        chatMessageId: "chatmsg_123",
        documentChunkId: "docchunk_123",
        documentId: "doc_123",
        documentSourceSpanId: "docspan_123",
        env,
        fetch,
        metadata: {
          confidence: "high",
        },
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "docchunk_123",
        resourceType: "document_chunk",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats record-citation",
      ok: true,
      status: 201,
    })

    expect(requests).toEqual([
      {
        body: undefined,
        method: "POST",
        target: "https://api.example.test/chats/chat_123/archive",
      },
      {
        body: {
          agentProfileId: undefined,
          displayName: "Test User",
          participantType: "user",
          userId: "user_123",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/participants",
      },
      {
        body: {
          agentRunId: undefined,
          aiGenerationId: undefined,
          metadata: {
            channel: "cli",
          },
          parts: [
            {
              text: "Summarize this.",
              type: "text",
            },
          ],
          role: "user",
          source: "human",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/messages",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/chats/chat_123/messages",
      },
      {
        body: {
          chatMessageId: "chatmsg_123",
          label: "Policy",
          metadata: {
            source: "cli",
          },
          resourceId: "doc_123",
          resourceType: "document",
          storageObjectId: "obj_123",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/attachments",
      },
      {
        body: {
          chatMessageId: "chatmsg_123",
          documentChunkId: "docchunk_123",
          documentId: "doc_123",
          documentSourceSpanId: "docspan_123",
          metadata: {
            confidence: "high",
          },
          partIndex: 0,
          quoteHash: "sha256:quote",
          resourceId: "docchunk_123",
          resourceType: "document_chunk",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/citations",
      },
    ])
  })

  it("exposes chat stream lifecycle commands through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      return Response.json(
        {
          ...streamResponse,
          status: readFetchInputUrl(input).endsWith("/fail")
            ? "failed"
            : readFetchInputUrl(input).endsWith("/cancel")
              ? "canceled"
              : readFetchInputUrl(input).endsWith("/complete")
                ? "completed"
                : "streaming",
        },
        {
          status: readFetchInputUrl(input).endsWith("/streams") ? 201 : 200,
        }
      )
    }

    await expect(
      runChatStreamStart({
        apiKey: "test-key",
        aiGenerationId: "aigen_123",
        chatId: "chat_123",
        env,
        fetch,
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "chats start-stream",
      ok: true,
      status: 201,
    })
    await expect(
      runChatStreamComplete({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        fetch,
        responseMessageId: "chatmsg_456",
        streamId: "chatstream_123",
      })
    ).resolves.toMatchObject({
      command: "chats complete-stream",
      ok: true,
      status: 200,
    })
    await expect(
      runChatStreamFail({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
        fetch,
        streamId: "chatstream_123",
      })
    ).resolves.toMatchObject({
      command: "chats fail-stream",
      ok: true,
      status: 200,
    })
    await expect(
      runChatStreamCancel({
        apiKey: "test-key",
        chatId: "chat_123",
        env,
        fetch,
        streamId: "chatstream_123",
      })
    ).resolves.toMatchObject({
      command: "chats cancel-stream",
      ok: true,
      status: 200,
    })

    expect(requests).toEqual([
      {
        body: {
          agentRunId: undefined,
          aiGenerationId: "aigen_123",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/streams",
      },
      {
        body: {
          responseMessageId: "chatmsg_456",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/streams/chatstream_123/complete",
      },
      {
        body: {
          errorCode: "provider_error",
          errorMessage: "Provider failed.",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/streams/chatstream_123/fail",
      },
      {
        body: undefined,
        method: "POST",
        target: "https://api.example.test/chats/chat_123/streams/chatstream_123/cancel",
      },
    ])
  })
})
