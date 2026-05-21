export const workspaceIdPrefix = "workspace_"

export const workspaceResourceType = "workspace"

export function createWorkspaceId(): string {
  return `${workspaceIdPrefix}${crypto.randomUUID()}`
}
