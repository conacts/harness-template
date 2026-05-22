import type { ChatSdkTestConfigRecord } from "../types.js"

export function buildChatSdkTestConfigRecord(
  overrides: Partial<ChatSdkTestConfigRecord> = {}
): ChatSdkTestConfigRecord {
  return {
    dedupeTtlMs: 10_000,
    fallbackStreamingPlaceholderText: null,
    streamingUpdateIntervalMs: 500,
    userName: "harness-test",
    ...overrides,
  }
}
