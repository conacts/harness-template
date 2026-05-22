export const chatAuditActions = {
  conversationArchived: "conversation.archived",
  conversationCreated: "conversation.created",
  messageCitationRecorded: "conversation.citation.recorded",
  messagePosted: "conversation.message.posted",
  participantAdded: "conversation.participant.added",
  streamCompleted: "conversation.stream.completed",
  streamCanceled: "conversation.stream.canceled",
  streamFailed: "conversation.stream.failed",
  streamStarted: "conversation.stream.started",
} as const satisfies Record<
  | "conversationArchived"
  | "conversationCreated"
  | "messageCitationRecorded"
  | "messagePosted"
  | "participantAdded"
  | "streamCanceled"
  | "streamCompleted"
  | "streamFailed"
  | "streamStarted",
  string
>

export type ChatAuditAction = (typeof chatAuditActions)[keyof typeof chatAuditActions]
