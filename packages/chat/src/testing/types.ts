import type { CreateChatSdkOptions } from "../sdk/index.js"

export const chatTestDate = new Date("2026-01-01T00:00:00.000Z")

export type ChatScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type ChatScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ChatScenarioCleanupHint = {
  readonly operation: ChatScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ChatSdkTestConfigRecord = {
  readonly dedupeTtlMs: number
  readonly fallbackStreamingPlaceholderText: string | null
  readonly streamingUpdateIntervalMs: number
  readonly userName: string
}

export type ChatSdkTestOptions = CreateChatSdkOptions & ChatSdkTestConfigRecord
