import { assert, describe, it } from "@effect/vitest"
import { Message, parseMarkdown } from "chat"
import { Effect } from "effect"

import { ChatConfigurationError, ChatSdkError } from "../errors.js"
import {
  createChatSdkConfig,
  createChatSdkEffect,
  registerChatSdkHandlersEffect,
  toAiMessagesEffect,
} from "./index.js"

describe("chat SDK wrapper", () => {
  it.effect("creates a memory-backed Chat SDK config without platform adapters", () =>
    Effect.gen(function* () {
      const config = yield* createChatSdkConfig({
        userName: "  harness-test  ",
      })

      assert.strictEqual(config.userName, "harness-test")
      assert.deepStrictEqual(config.adapters, {})
      assert.strictEqual(config.state.constructor.name, "MemoryStateAdapter")
    })
  )

  it.effect("validates numeric Chat SDK config settings", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createChatSdkConfig({
          dedupeTtlMs: 0,
        })
      )

      assert.ok(error instanceof ChatConfigurationError)
      assert.strictEqual(error.setting, "dedupeTtlMs")
    })
  )

  it.effect("creates a lazy memory-backed Chat instance without env credentials", () =>
    Effect.gen(function* () {
      const chat = yield* createChatSdkEffect({
        userName: "memory-only-chat",
      })

      yield* Effect.promise(() => chat.initialize())
      yield* Effect.promise(() => chat.shutdown())

      assert.strictEqual(chat.getState().constructor.name, "MemoryStateAdapter")
      assert.strictEqual(chat.getUserName(), "memory-only-chat")
    })
  )

  it.effect("does not initialize platform adapters at import or Effect construction time", () =>
    Effect.gen(function* () {
      let createAdapterCalls = 0
      const program = createChatSdkEffect({
        createAdapters: () => {
          createAdapterCalls += 1

          return {}
        },
      })

      assert.strictEqual(createAdapterCalls, 0)

      const chat = yield* program

      assert.strictEqual(createAdapterCalls, 1)
      assert.strictEqual(chat.getState().constructor.name, "MemoryStateAdapter")
    })
  )

  it.effect("fails loudly when eager and lazy adapters are both configured", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createChatSdkEffect({
          adapters: {},
          createAdapters: () => ({}),
        })
      )

      assert.ok(error instanceof ChatConfigurationError)
      assert.strictEqual(error.setting, "adapters")
    })
  )

  it.effect("wraps adapter initialization failures as Chat SDK errors", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createChatSdkEffect({
          createAdapters: () => {
            throw new Error("missing platform credential")
          },
        })
      )

      assert.ok(error instanceof ChatSdkError)
      assert.strictEqual(error.operation, "createAdapters")
    })
  )

  it.effect("registers supported Chat SDK handlers through a controlled helper", () =>
    Effect.gen(function* () {
      const chat = yield* createChatSdkEffect()

      yield* registerChatSdkHandlersEffect(chat, {
        actions: [
          {
            actionIds: "approve",
            handler: async () => {},
          },
        ],
        directMessages: [async () => {}],
        mentions: [async () => {}],
        patternMessages: [
          {
            handler: async () => {},
            pattern: /^status/i,
          },
        ],
        slashCommands: [
          {
            commands: "/status",
            handler: async () => {},
          },
        ],
        subscribedMessages: [async () => {}],
      })

      yield* Effect.promise(() => chat.shutdown())
    })
  )

  it.effect("converts Chat SDK messages to AI SDK model messages through a controlled helper", () =>
    Effect.gen(function* () {
      const messages = [
        new Message({
          attachments: [],
          author: {
            fullName: "Test User",
            isBot: false,
            isMe: false,
            userId: "user_1",
            userName: "test-user",
          },
          formatted: parseMarkdown("Hello from chat."),
          id: "message_1",
          metadata: {
            dateSent: new Date("2026-01-01T00:00:00.000Z"),
            edited: false,
          },
          raw: {},
          text: "Hello from chat.",
          threadId: "test:thread_1",
        }),
      ]

      const aiMessages = yield* toAiMessagesEffect(messages)

      assert.deepStrictEqual(aiMessages, [
        {
          content: "Hello from chat.",
          role: "user",
        },
      ])
    })
  )
})
