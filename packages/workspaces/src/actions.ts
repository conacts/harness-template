import { defineAction, type ActionDefinition } from "@repo/actions"

import { workspaceToolSurfaceIds, workspaceToolSurfaceNames } from "./action-surfaces.js"
import { workspaceAuditActions } from "./audit/actions.js"

export const workspaceActionManifest = [
  defineAction({
    id: "workspaces.list",
    kind: "query",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["read"], resource: "workspace" }],
    surfaces: [
      { operationId: "listWorkspaces", type: "api" },
      { command: "workspaces list", type: "cli" },
    ],
  }),
  defineAction({
    id: "workspaces.get",
    kind: "query",
    owner: "@repo/workspaces",
    requiredPermissions: [{ permissions: ["read"], resource: "workspace" }],
    surfaces: [
      { operationId: "getWorkspace", type: "api" },
      { command: "workspaces get", type: "cli" },
      {
        id: workspaceToolSurfaceIds.getWorkspace,
        toolName: workspaceToolSurfaceNames.getWorkspace,
        type: "tool",
      },
    ],
    tool: {
      id: workspaceToolSurfaceIds.getWorkspace,
      toolName: workspaceToolSurfaceNames.getWorkspace,
    },
  }),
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
