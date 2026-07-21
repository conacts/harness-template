import { defineAction, type ActionDefinition } from "@repo/actions"

import { organizationApiKeyAuditActions } from "./api-key/product.js"

export const authActionManifest = [
  defineAction({
    id: "api_keys.list",
    kind: "query",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["read"], resource: "api_key" }],
    surfaces: [{ operationId: "listOrganizationApiKeys", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: organizationApiKeyAuditActions.created, outcomes: ["success"] }],
    id: "api_keys.create",
    kind: "mutation",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["create"], resource: "api_key" }],
    surfaces: [{ operationId: "createOrganizationApiKey", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: organizationApiKeyAuditActions.revoked, outcomes: ["success"] }],
    id: "api_keys.revoke",
    kind: "mutation",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["delete"], resource: "api_key" }],
    surfaces: [{ operationId: "revokeOrganizationApiKey", type: "api" }],
  }),
] satisfies readonly ActionDefinition[]
