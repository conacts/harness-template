export const chatAuditActions = {
  chatArchived: "chat.archived",
  chatCreated: "chat.created",
  messageCitationRecorded: "chat.citation.recorded",
  messagePosted: "chat.message.posted",
  participantAdded: "chat.participant.added",
  streamCompleted: "chat.stream.completed",
  streamCanceled: "chat.stream.canceled",
  streamFailed: "chat.stream.failed",
  streamStarted: "chat.stream.started",
} as const satisfies Record<
  | "chatArchived"
  | "chatCreated"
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
