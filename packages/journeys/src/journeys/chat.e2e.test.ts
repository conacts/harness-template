import { Effect } from "effect"

import { createChatTranscriptFlow, expectAuditActionsFlow } from "../flows/index.js"
import { runJourneyStepEffect } from "../flows/effect.js"
import { archiveConversationStep, listConversationsStep } from "../steps/index.js"
import { describe, expect, test } from "../test.js"

describe("chat API journey", () => {
  test("records a conversation transcript with AI response lifecycle and audit events", async ({
    scenario,
  }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const transcript = yield* createChatTranscriptFlow({ scenario })
        const archived = yield* runJourneyStepEffect("archive conversation", () =>
          archiveConversationStep(scenario.api, {
            conversationId: transcript.conversation.id,
          })
        )
        const listedArchived = yield* runJourneyStepEffect("list archived conversations", () =>
          listConversationsStep(scenario.api, {
            status: "archived",
            workspaceId: scenario.workspaceId,
          })
        )
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "ai.generation.completed",
            "ai.generation.started",
            "conversation.archived",
            "conversation.citation.recorded",
            "conversation.created",
            "conversation.message.posted",
            "conversation.participant.added",
            "conversation.stream.canceled",
            "conversation.stream.completed",
            "conversation.stream.failed",
            "conversation.stream.started",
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
      scenario.api.postConversationMessage(
        {
          conversationId: result.conversation.id,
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

    expect(result.conversation.organizationId).toBe(scenario.organizationId)
    expect(result.conversation.workspaceId).toBe(scenario.workspaceId)
    expect(result.listedActive.conversations.map((record) => record.id)).toContain(
      result.conversation.id
    )
    expect(result.fetched.id).toBe(result.conversation.id)
    expect(result.participant.userId).toBe(scenario.userId)
    expect(result.userMessage.partTypes).toEqual(["text"])
    expect(result.attachment.conversationMessageId).toBe(result.userMessage.id)
    expect(result.aiGeneration.status).toBe("completed")
    expect(result.aiGeneration.text).toContain("Fake AI response")
    expect(result.streamToComplete.status).toBe("streaming")
    expect(result.assistantMessage.aiGenerationId).toBe(result.aiGeneration.generationId)
    expect(result.citation.conversationMessageId).toBe(result.assistantMessage.id)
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
    expect(result.listedArchived.conversations.map((record) => record.id)).toContain(
      result.conversation.id
    )
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "ai.generation.completed",
        "ai.generation.started",
        "conversation.archived",
        "conversation.citation.recorded",
        "conversation.created",
        "conversation.message.posted",
        "conversation.participant.added",
        "conversation.stream.canceled",
        "conversation.stream.completed",
        "conversation.stream.failed",
        "conversation.stream.started",
        "workspace.created",
      ])
    )
  })
})
