import { Effect } from "effect"

import {
  createAgentLinkedChatFlow,
  createChatTranscriptFlow,
  expectAuditActionsFlow,
} from "../flows/index.js"
import { runJourneyStepEffect } from "../flows/effect.js"
import { archiveChatStep, listChatsStep } from "../steps/index.js"
import { describe, expect, test } from "../test.js"

describe("chat API journey", () => {
  test("records a chat transcript with AI response lifecycle and audit events", async ({
    scenario,
  }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const transcript = yield* createChatTranscriptFlow({ scenario })
        const archived = yield* runJourneyStepEffect("archive chat", () =>
          archiveChatStep(scenario.api, {
            chatId: transcript.chat.id,
          })
        )
        const listedArchived = yield* runJourneyStepEffect("list archived chats", () =>
          listChatsStep(scenario.api, {
            status: "archived",
            workspaceId: scenario.workspaceId,
          })
        )
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "ai.generation.completed",
            "ai.generation.started",
            "chat.archived",
            "chat.citation.recorded",
            "chat.created",
            "chat.message.posted",
            "chat.participant.added",
            "chat.stream.canceled",
            "chat.stream.completed",
            "chat.stream.failed",
            "chat.stream.started",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...transcript,
          archived,
          auditActions: audit.actions,
          listedArchived,
        }
      })
    )

    await expect(
      scenario.api.postChatMessage(
        {
          chatId: result.chat.id,
        },
        {
          parts: [
            {
              text: "This should fail after archive.",
              type: "text",
            },
          ],
          role: "user",
          source: "human",
          workspaceId: scenario.workspaceId,
        }
      )
    ).rejects.toMatchObject({
      details: {
        status: 409,
      },
    })

    expect(result.chat.organizationId).toBe(scenario.organizationId)
    expect(result.chat.workspaceId).toBe(scenario.workspaceId)
    expect(result.listedActive.chats.map((record) => record.id)).toContain(result.chat.id)
    expect(result.fetched.id).toBe(result.chat.id)
    expect(result.participant.userId).toBe(scenario.userId)
    expect(result.userMessage.partTypes).toEqual(["text"])
    expect(result.attachment.chatMessageId).toBe(result.userMessage.id)
    expect(result.aiGeneration.status).toBe("completed")
    expect(result.aiGeneration.text).toContain("Fake AI response")
    expect(result.streamToComplete.status).toBe("streaming")
    expect(result.assistantMessage.aiGenerationId).toBe(result.aiGeneration.generationId)
    expect(result.citation.chatMessageId).toBe(result.assistantMessage.id)
    expect(result.completedStream.status).toBe("completed")
    expect(result.completedStream.responseMessageId).toBe(result.assistantMessage.id)
    expect(result.failedStream.status).toBe("failed")
    expect(result.canceledStream.status).toBe("canceled")
    expect(result.transcript.total).toBe(2)
    expect(result.transcript.messages.map((message) => message.id)).toEqual([
      result.userMessage.id,
      result.assistantMessage.id,
    ])
    expect(result.archived.status).toBe("archived")
    expect(result.listedArchived.chats.map((record) => record.id)).toContain(result.chat.id)
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "ai.generation.completed",
        "ai.generation.started",
        "chat.archived",
        "chat.citation.recorded",
        "chat.created",
        "chat.message.posted",
        "chat.participant.added",
        "chat.stream.canceled",
        "chat.stream.completed",
        "chat.stream.failed",
        "chat.stream.started",
        "workspace.created",
      ])
    )
  })

  test("records an assistant message linked to a chat-origin agent run", async ({ scenario }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const linkedChat = yield* createAgentLinkedChatFlow({ scenario })
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "agent.profile.created",
            "agent.run.completed",
            "agent.run.started",
            "chat.created",
            "chat.message.posted",
            "chat.participant.added",
            "chat.stream.completed",
            "chat.stream.started",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...linkedChat,
          auditActions: audit.actions,
        }
      })
    )

    expect(result.profile.organizationId).toBe(scenario.organizationId)
    expect(result.agentParticipant.participantType).toBe("agent")
    expect(result.startedRun.chatId).toBe(result.chat.id)
    expect(result.startedRun.triggerMessageId).toBe(result.userMessage.id)
    expect(result.startedRun.workspaceId).toBe(scenario.workspaceId)
    expect(result.stream.agentRunId).toBe(result.startedRun.id)
    expect(result.assistantMessage.agentRunId).toBe(result.startedRun.id)
    expect(result.assistantMessage.aiGenerationId).toBeNull()
    expect(result.assistantMessage.role).toBe("assistant")
    expect(result.assistantMessage.source).toBe("agent")
    expect(result.completedStream.responseMessageId).toBe(result.assistantMessage.id)
    expect(result.completedRun.status).toBe("completed")
    expect(result.transcript.messages.map((message) => message.id)).toEqual([
      result.userMessage.id,
      result.assistantMessage.id,
    ])
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "agent.profile.created",
        "agent.run.completed",
        "agent.run.started",
        "chat.created",
        "chat.message.posted",
        "chat.participant.added",
        "chat.stream.completed",
        "chat.stream.started",
        "workspace.created",
      ])
    )
  })
})
