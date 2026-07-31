import { defineAction, type ActionDefinition } from "@repo/actions"

import { organizationApiKeyAuditActions } from "./api-key/product.js"
import { organizationCreatedAuditAction } from "./organization/audit.js"

export const authActionManifest = [
  defineAction({
    auditExpectations: [
      {
        action: organizationCreatedAuditAction,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: ["packages/auth/src/organization/audit.ts"],
          servicePaths: ["packages/auth/src/better-auth.ts"],
          tests: [{ kind: "unit", path: "packages/auth/src/organization/audit.unit.test.ts" }],
        },
      },
    ],
    description:
      "Create the signed-in account's organization and initial owner membership through Better Auth.",
    id: "organizations.create",
    journeyRequirements: [{ journeyId: "organizations.onboarding", mode: "api-live" }],
    kind: "mutation",
    owner: "@repo/auth",
    requiredPermissions: [{ permissions: ["create"], resource: "organization" }],
    surfaces: ["api"],
  }),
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
