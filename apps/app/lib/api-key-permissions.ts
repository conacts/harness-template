import { normalizeOrganizationApiKeyGrant, type ApiPermissionSet } from "@repo/auth/api-key-policy"

export function composeApiKeyPermissionSet(selected: ReadonlySet<string>): ApiPermissionSet {
  const permissions = new Map<string, Set<string>>()

  for (const value of selected) {
    const [resource, action] = value.split(":")
    if (!resource || !action) continue

    addPermission(permissions, resource, action)
  }

  const input = Object.fromEntries(
    [...permissions.entries()].map(([resource, actions]) => [resource, [...actions]])
  )

  return normalizeOrganizationApiKeyGrant(input) ?? {}
}

function addPermission(permissions: Map<string, Set<string>>, resource: string, action: string) {
  const actions = permissions.get(resource) ?? new Set<string>()

  actions.add(action)
  permissions.set(resource, actions)
}
