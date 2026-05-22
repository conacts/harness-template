export const workspaceAuditActions = {
  created: "workspace.created",
  deleted: "workspace.deleted",
  updated: "workspace.updated",
} satisfies Record<"created" | "deleted" | "updated", string>

export type WorkspaceAuditAction =
  (typeof workspaceAuditActions)[keyof typeof workspaceAuditActions]
