import type { CreateChatSdkOptions } from "../sdk/index.js"

export const chatTestDate = new Date("2026-01-01T00:00:00.000Z")

export type ChatSdkTestConfigRecord = {
  readonly dedupeTtlMs: number
  readonly fallbackStreamingPlaceholderText: string | null
  readonly streamingUpdateIntervalMs: number
  readonly userName: string
}

export type ChatSdkTestOptions = CreateChatSdkOptions & ChatSdkTestConfigRecord
