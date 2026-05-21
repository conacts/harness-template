export const workspaceAuditActions = {
  created: "workspace.created",
} satisfies Record<"created", string>

export type WorkspaceAuditAction =
  (typeof workspaceAuditActions)[keyof typeof workspaceAuditActions]
