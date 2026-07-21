export type ApiPermissionSet = Record<string, string[]>

const secondsPerDay = 60 * 60 * 24

export const apiKeyConstraints = {
  expiration: {
    maximumDays: 365,
    maximumSeconds: secondsPerDay * 365,
    minimumDays: 1,
    minimumSeconds: secondsPerDay,
  },
  name: {
    maximumLength: 128,
    minimumLength: 1,
  },
  startingCharactersLength: 12,
} as const

export const defaultApiKeyPermissions = {
  member: ["read"],
  organization: ["read"],
} satisfies ApiPermissionSet

export const organizationApiKeyGrantVocabulary = {
  member: ["read"],
  organization: ["read", "write"],
  workspace: ["create", "delete", "read", "update"],
} as const

export type OrganizationApiKeyGrantResource = keyof typeof organizationApiKeyGrantVocabulary

export type OrganizationApiKeyGrantSelection = {
  [Resource in OrganizationApiKeyGrantResource]: {
    readonly action: (typeof organizationApiKeyGrantVocabulary)[Resource][number]
    readonly resource: Resource
  }
}[OrganizationApiKeyGrantResource]

export const organizationApiKeySelectableGrants = [
  { action: "read", resource: "organization" },
  { action: "read", resource: "member" },
  { action: "read", resource: "workspace" },
  { action: "create", resource: "workspace" },
  { action: "update", resource: "workspace" },
  { action: "delete", resource: "workspace" },
] satisfies readonly OrganizationApiKeyGrantSelection[]

export type OrganizationApiKeySelectableGrant = (typeof organizationApiKeySelectableGrants)[number]

export function isApiPermissionSet(value: unknown): value is ApiPermissionSet {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false
  }

  return Object.values(value).every(
    (actions) => Array.isArray(actions) && actions.every((action) => typeof action === "string")
  )
}

export function normalizeOrganizationApiKeyGrant(input: unknown): ApiPermissionSet | null {
  if (!isApiPermissionSet(input)) {
    return null
  }

  const permissions = new Map<string, Set<string>>()

  for (const [rawResource, rawActions] of Object.entries(input)) {
    const resource = rawResource.trim()
    const allowedActions = resolveOrganizationApiKeyGrantActions(resource)

    if (!allowedActions || rawActions.length === 0) {
      return null
    }

    for (const rawAction of rawActions) {
      const action = rawAction.trim()

      if (!action || !allowedActions.includes(action)) {
        return null
      }

      addPermission(permissions, resource, action)
    }
  }

  if (permissions.size === 0) {
    return null
  }

  const workspaceActions = permissions.get("workspace")

  if (workspaceActions?.has("read")) {
    addPermission(permissions, "organization", "read")
  }

  if (
    workspaceActions?.has("create") ||
    workspaceActions?.has("delete") ||
    workspaceActions?.has("update")
  ) {
    addPermission(permissions, "organization", "write")
  }

  return Object.fromEntries(
    [...permissions.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([resource, actions]) => [resource, [...actions].sort()])
  )
}

function resolveOrganizationApiKeyGrantActions(resource: string): readonly string[] | null {
  switch (resource) {
    case "member":
      return organizationApiKeyGrantVocabulary.member
    case "organization":
      return organizationApiKeyGrantVocabulary.organization
    case "workspace":
      return organizationApiKeyGrantVocabulary.workspace
    default:
      return null
  }
}

function addPermission(
  permissions: Map<string, Set<string>>,
  resource: string,
  action: string
): void {
  const actions = permissions.get(resource) ?? new Set<string>()

  actions.add(action)
  permissions.set(resource, actions)
}
