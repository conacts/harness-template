import { defineAction, type ActionDefinition } from "@repo/actions"

import { organizationApiKeyAuditActions } from "./api-key/product.js"

export const authActionManifest = [
  defineAction({
    id: "api_keys.list",
    kind: "query",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["read"], resource: "apiKey" }],
    surfaces: [{ operationId: "listOrganizationApiKeys", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: organizationApiKeyAuditActions.created, outcomes: ["success"] }],
    id: "api_keys.create",
    kind: "mutation",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["create"], resource: "apiKey" }],
    surfaces: [{ operationId: "createOrganizationApiKey", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: organizationApiKeyAuditActions.updated, outcomes: ["success"] }],
    id: "api_keys.update",
    kind: "mutation",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["update"], resource: "apiKey" }],
    surfaces: [{ operationId: "updateOrganizationApiKey", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: organizationApiKeyAuditActions.revoked, outcomes: ["success"] }],
    id: "api_keys.revoke",
    kind: "mutation",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["delete"], resource: "apiKey" }],
    surfaces: [{ operationId: "revokeOrganizationApiKey", type: "api" }],
  }),
] satisfies readonly ActionDefinition[]
