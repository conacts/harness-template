import { createMemoryState } from "@chat-adapter/state-memory"
import type { StateAdapter } from "chat"
import { Effect } from "effect"

export type ChatSdkStateAdapter = StateAdapter

export function createMemoryChatState(): ChatSdkStateAdapter {
  return createMemoryState()
}

export const createMemoryChatStateEffect = Effect.fn("chat.sdk.state.createMemory")(() =>
  Effect.succeed(createMemoryChatState())
)
