import type { ModelMessage } from "ai"

export type AgentSdkTranscriptMessage = {
  readonly content: string
  readonly role: "assistant" | "system" | "user"
}

export function toAgentModelMessages(
  messages: readonly AgentSdkTranscriptMessage[]
): ModelMessage[] {
  return messages.map((message) => ({
    content: message.content,
    role: message.role,
  }))
}
