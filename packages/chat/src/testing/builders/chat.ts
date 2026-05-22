import { buildChatSdkTestConfigRecord } from "../factories/chat.js"
import type { ChatSdkTestConfigRecord } from "../types.js"

export type ChatSdkTestConfigBuilder = {
  readonly dedupeTtlMs: (value: number) => ChatSdkTestConfigBuilder
  readonly fallbackStreamingPlaceholderText: (value: string | null) => ChatSdkTestConfigBuilder
  readonly streamingUpdateIntervalMs: (value: number) => ChatSdkTestConfigBuilder
  readonly userName: (value: string) => ChatSdkTestConfigBuilder
  readonly build: () => ChatSdkTestConfigRecord
}

export function chatSdkTestConfigBuilder(
  overrides: Partial<ChatSdkTestConfigRecord> = {}
): ChatSdkTestConfigBuilder {
  let values = buildChatSdkTestConfigRecord(overrides)

  const builder: ChatSdkTestConfigBuilder = {
    dedupeTtlMs(value) {
      values = {
        ...values,
        dedupeTtlMs: value,
      }

      return builder
    },
    fallbackStreamingPlaceholderText(value) {
      values = {
        ...values,
        fallbackStreamingPlaceholderText: value,
      }

      return builder
    },
    streamingUpdateIntervalMs(value) {
      values = {
        ...values,
        streamingUpdateIntervalMs: value,
      }

      return builder
    },
    userName(value) {
      values = {
        ...values,
        userName: value,
      }

      return builder
    },
    build() {
      return { ...values }
    },
  }

  return builder
}
