import {
  normalizeOrganizationApiKeyGrant,
  organizationApiKeySelectableGrants,
  type ApiPermissionSet,
} from "@repo/auth/organization-api-key-policy"

export function composeApiKeyPermissionSet(selected: ReadonlySet<string>): ApiPermissionSet {
  const permissions = new Map<string, Set<string>>()

  for (const value of selected) {
    const [resource, action] = value.split(":")
    if (
      resource === undefined ||
      resource.length === 0 ||
      action === undefined ||
      action.length === 0
    ) {
      continue
    }

    addPermission(permissions, resource, action)
  }

  const input = Object.fromEntries(
    [...permissions.entries()].map(([resource, actions]) => [resource, [...actions]])
  )

  return normalizeOrganizationApiKeyGrant(input) ?? {}
}

export function readApiKeyPermissionSelection(
  permissions: ApiPermissionSet | null
): ReadonlySet<string> {
  const selected = new Set<string>()

  for (const grant of organizationApiKeySelectableGrants) {
    if (permissions?.[grant.resource]?.includes(grant.action) === true) {
      selected.add(`${grant.resource}:${grant.action}`)
    }
  }

  return selected
}

export function haveSameApiKeyPermissionSelection(
  left: ReadonlySet<string>,
  right: ReadonlySet<string>
): boolean {
  if (left.size !== right.size) {
    return false
  }

  for (const permission of left) {
    if (!right.has(permission)) {
      return false
    }
  }

  return true
}

function addPermission(permissions: Map<string, Set<string>>, resource: string, action: string) {
  const actions = permissions.get(resource) ?? new Set<string>()

  actions.add(action)
  permissions.set(resource, actions)
}
