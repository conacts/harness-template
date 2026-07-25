import { defineAction, type ActionDefinition } from "@repo/actions"

import { workspaceAuditActions } from "./audit/actions.js"

const workspaceAuditRecorderPath = "packages/workspaces/src/audit/recorders.ts"
const workspaceIntegrationTestPath = "packages/workspaces/src/service.int.test.ts"
const workspaceServicePath = "packages/workspaces/src/service.ts"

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
    ],
  }),
  defineAction({
    auditExpectations: [
      {
        action: workspaceAuditActions.created,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [workspaceAuditRecorderPath],
          servicePaths: [workspaceServicePath],
          tests: [{ kind: "rollback", path: workspaceIntegrationTestPath }],
        },
      },
    ],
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
    auditExpectations: [
      {
        action: workspaceAuditActions.updated,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [workspaceAuditRecorderPath],
          servicePaths: [workspaceServicePath],
          tests: [{ kind: "rollback", path: workspaceIntegrationTestPath }],
        },
      },
    ],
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
    auditExpectations: [
      {
        action: workspaceAuditActions.deleted,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [workspaceAuditRecorderPath],
          servicePaths: [workspaceServicePath],
          tests: [{ kind: "rollback", path: workspaceIntegrationTestPath }],
        },
      },
    ],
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
