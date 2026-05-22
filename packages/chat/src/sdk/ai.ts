import type { Message } from "chat"
import type { AiMessage, ToAiMessagesOptions } from "chat/ai"
import { Effect } from "effect"

import { ChatSdkError } from "../errors.js"

export type ChatSdkAiMessage = AiMessage
export type ChatSdkToAiMessagesOptions = ToAiMessagesOptions

export const toAiMessagesEffect = Effect.fn("chat.sdk.ai.toAiMessages")(function* (
  messages: readonly Message[],
  options?: ChatSdkToAiMessagesOptions
) {
  const { toAiMessages } = yield* Effect.tryPromise({
    try: () => import("chat/ai"),
    catch: (cause) =>
      new ChatSdkError({
        operation: "importToAiMessages",
        cause,
      }),
  })

  return yield* Effect.tryPromise({
    try: () => toAiMessages(Array.from(messages), options),
    catch: (cause) =>
      new ChatSdkError({
        operation: "toAiMessages",
        cause,
      }),
  })
})
