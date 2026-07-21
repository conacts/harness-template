export type ApiKeyPermissionSet = Record<string, string[]>

const workspaceMutationActions = new Set(["create", "delete", "update"])

export function composeApiKeyPermissionSet(selected: ReadonlySet<string>): ApiKeyPermissionSet {
  const permissions = new Map<string, Set<string>>()

  for (const value of selected) {
    const [resource, action] = value.split(":")
    if (!resource || !action) continue

    addPermission(permissions, resource, action)
  }

  const workspaceActions = permissions.get("workspace")

  if (workspaceActions?.has("read")) {
    addPermission(permissions, "organization", "read")
  }

  if ([...(workspaceActions ?? [])].some((action) => workspaceMutationActions.has(action))) {
    addPermission(permissions, "organization", "write")
  }

  return Object.fromEntries(
    [...permissions.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([resource, actions]) => [resource, [...actions].sort()])
  )
}

function addPermission(permissions: Map<string, Set<string>>, resource: string, action: string) {
  const actions = permissions.get(resource) ?? new Set<string>()

  actions.add(action)
  permissions.set(resource, actions)
}
