import { createAccessControl } from "better-auth/plugins/access"
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access"

import { apiKeyPermissions } from "../api-key/policy.js"
import type { ProductPermissionSet } from "../actor.js"

export const organizationPermissionStatements = {
  ...defaultStatements,
  organization: [...defaultStatements.organization, "read", "write"],
  member: [...defaultStatements.member, "read", "write"],
  apiKey: apiKeyPermissions.apiKey,
  workspace: ["create", "read", "update", "delete"],
} as const

export const organizationAccessControl = createAccessControl(organizationPermissionStatements)

export const organizationRoles = {
  owner: organizationAccessControl.newRole({
    ...ownerAc.statements,
    organization: ["update", "delete", "read", "write"],
    member: ["create", "update", "delete", "read", "write"],
    apiKey: ["create", "read", "update", "delete"],
    workspace: ["create", "read", "update", "delete"],
  }),
  admin: organizationAccessControl.newRole({
    ...adminAc.statements,
    organization: ["update", "read", "write"],
    member: ["create", "update", "delete", "read", "write"],
    apiKey: ["create", "read", "update", "delete"],
    workspace: ["create", "read", "update", "delete"],
  }),
  member: organizationAccessControl.newRole({
    ...memberAc.statements,
    organization: ["read"],
    member: ["read"],
    apiKey: ["read"],
    workspace: ["read"],
  }),
}

export function resolveOrganizationRolePermissions(role: string): ProductPermissionSet {
  const permissions: ProductPermissionSet = {}

  for (const roleName of role.split(",").map((value) => value.trim())) {
    if (!isOrganizationRoleName(roleName)) {
      continue
    }

    const statements: unknown = organizationRoles[roleName].statements
    if (!isUnknownRecord(statements)) {
      continue
    }

    for (const [resource, actions] of Object.entries(statements)) {
      const actionValues = readStringArray(actions)
      permissions[resource] = [
        ...new Set([...(permissions[resource] ?? []), ...actionValues]),
      ].sort((left, right) => left.localeCompare(right))
    }
  }

  return Object.fromEntries(
    Object.entries(permissions).sort(([left], [right]) => left.localeCompare(right))
  )
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const entries: unknown[] = value
  return entries.flatMap((entry) => (typeof entry === "string" ? [entry] : []))
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isOrganizationRoleName(role: string): role is keyof typeof organizationRoles {
  return Object.hasOwn(organizationRoles, role)
}
