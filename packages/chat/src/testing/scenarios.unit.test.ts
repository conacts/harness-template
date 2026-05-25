import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createPrivateChatTranscriptScenarioEffect } from "./scenarios/index.js"

describe("chat testing scenarios", () => {
  it.effect("creates a private transcript with user and assistant messages", () =>
    Effect.gen(function* () {
      const scenario = yield* createPrivateChatTranscriptScenarioEffect()

      assert.strictEqual(scenario.chat.visibility, "private")
      assert.strictEqual(scenario.userParticipant.participantType, "user")
      assert.strictEqual(scenario.agentParticipant.participantType, "agent")
      assert.strictEqual(scenario.userMessage.role, "user")
      assert.strictEqual(scenario.assistantMessage.role, "assistant")
      assert.strictEqual(scenario.assistantMessage.source, "agent")
      assert.strictEqual(scenario.completedStream.status, "completed")
      assert.deepStrictEqual(
        scenario.transcript.messages.map((message) => message.id),
        [scenario.userMessage.id, scenario.assistantMessage.id]
      )
      assert.deepStrictEqual(
        scenario.resources.map((resource) => resource.resourceType),
        [
          "chat",
          "chat_participant",
          "chat_participant",
          "chat_message",
          "chat_message",
          "chat_stream",
        ]
      )
      assert.deepStrictEqual(
        scenario.cleanupHints.map((hint) => hint.resourceType),
        [
          "chat_stream",
          "chat_message",
          "chat_message",
          "chat_participant",
          "chat_participant",
          "chat",
        ]
      )
      assert.ok(
        scenario.auditEvents.some((event) => event.action === "chat.message.posted"),
        "expected message-posted audit event"
      )
    })
  )

  it.effect("preserves explicit null workspace overrides", () =>
    Effect.gen(function* () {
      const scenario = yield* createPrivateChatTranscriptScenarioEffect({
        workspaceId: null,
      })

      assert.strictEqual(scenario.workspaceId, null)
      assert.strictEqual(scenario.chat.workspaceId, null)
      assert.strictEqual(scenario.context.workspaceId, null)
    })
  )
})
