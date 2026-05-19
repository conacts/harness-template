import { createAccessControl } from "better-auth/plugins/access"
import {
  adminAc,
  defaultStatements,
  memberAc,
} from "better-auth/plugins/organization/access"

import { apiKeyPermissions } from "./policy.js"

const organizationStatements = {
  ...defaultStatements,
  apiKey: apiKeyPermissions.apiKey,
} as const

export const organizationAccessControl = createAccessControl(
  organizationStatements
)

export const organizationRoles = {
  admin: organizationAccessControl.newRole({
    ...adminAc.statements,
    apiKey: ["create", "read", "update", "delete"],
  }),
  member: organizationAccessControl.newRole({
    ...memberAc.statements,
    apiKey: ["read"],
  }),
}
