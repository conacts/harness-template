import { defineAction, type ActionDefinition } from "@repo/actions"

import { workspaceAuditActions } from "./audit/actions.js"

export const workspaceActionManifest = [
  defineAction({
    auditExpectations: [{ action: workspaceAuditActions.created, outcomes: ["success"] }],
    id: "workspaces.create",
    kind: "mutation",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["create"], resource: "workspace" }],
    surfaces: ["api", "cli"],
  }),
  defineAction({
    auditExpectations: [{ action: workspaceAuditActions.updated, outcomes: ["success"] }],
    id: "workspaces.update",
    kind: "mutation",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["update"], resource: "workspace" }],
    surfaces: ["api", "cli"],
  }),
  defineAction({
    auditExpectations: [{ action: workspaceAuditActions.deleted, outcomes: ["success"] }],
    id: "workspaces.delete",
    kind: "mutation",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["delete"], resource: "workspace" }],
    surfaces: ["api", "cli"],
  }),
] satisfies readonly ActionDefinition[]
