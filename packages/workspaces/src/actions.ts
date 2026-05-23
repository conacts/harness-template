import { defineAction, type ActionDefinition } from "@repo/actions"

import { workspaceAuditActions } from "./audit/actions.js"

export const workspaceActionManifest = [
  defineAction({
    auditExpectations: [{ action: workspaceAuditActions.created, outcomes: ["success"] }],
    id: "workspaces.create",
    kind: "mutation",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["create"], resource: "workspace" }],
    surfaces: [
      { operationId: "createWorkspace", type: "api" },
      { command: "workspaces create", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: workspaceAuditActions.updated, outcomes: ["success"] }],
    id: "workspaces.update",
    kind: "mutation",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["update"], resource: "workspace" }],
    surfaces: [
      { operationId: "updateWorkspace", type: "api" },
      { command: "workspaces update", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: workspaceAuditActions.deleted, outcomes: ["success"] }],
    id: "workspaces.delete",
    kind: "mutation",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["delete"], resource: "workspace" }],
    surfaces: [
      { operationId: "deleteWorkspace", type: "api" },
      { command: "workspaces delete", type: "cli" },
    ],
  }),
] satisfies readonly ActionDefinition[]
