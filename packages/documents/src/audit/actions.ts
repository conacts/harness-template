export const documentAuditActions = {
  created: "document.created",
  parseCompleted: "document.parse.completed",
  parseFailed: "document.parse.failed",
  parseStarted: "document.parse.started",
  versionCreated: "document.version.created",
} as const

export type DocumentsAuditAction = (typeof documentAuditActions)[keyof typeof documentAuditActions]
