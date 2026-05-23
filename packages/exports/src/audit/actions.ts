export const exportAuditActions = {
  created: "export.created",
  completed: "export.completed",
  failed: "export.failed",
} as const

export type ExportAuditAction = (typeof exportAuditActions)[keyof typeof exportAuditActions]
