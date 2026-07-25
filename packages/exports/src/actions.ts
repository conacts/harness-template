import { defineAction, type ActionDefinition } from "@repo/actions"

import { exportToolSurfaceIds, exportToolSurfaceNames } from "./action-surfaces.js"
import { exportAuditActions } from "./audit/actions.js"

const exportAuditRecorderPath = "packages/exports/src/audit/recorders.ts"
const exportServicePath = "packages/exports/src/service/factory.ts"
const exportIntegrationTestPath = "packages/exports/src/service.int.test.ts"
const exportUnitTestPath = "packages/exports/src/service.unit.test.ts"

export const exportActionManifest = [
  defineAction({
    auditExpectations: [
      {
        action: exportAuditActions.created,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [exportAuditRecorderPath],
          servicePaths: [exportServicePath],
          tests: [
            { kind: "rollback", path: exportIntegrationTestPath },
            { kind: "unit", path: exportUnitTestPath },
          ],
        },
      },
      {
        action: exportAuditActions.completed,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [exportAuditRecorderPath],
          servicePaths: [exportServicePath],
          tests: [
            { kind: "rollback", path: exportIntegrationTestPath },
            { kind: "unit", path: exportUnitTestPath },
          ],
        },
      },
    ],
    id: "exports.create",
    journeyRequirements: [
      { journeyId: "exports.markdown", mode: "api-live" },
      { journeyId: "exports.markdown-access-denied", mode: "api-live" },
      { journeyId: "exports.agent-tool", mode: "api-live" },
    ],
    kind: "mutation",
    owner: "@repo/exports",
    requiredPermissions: [{ permissions: ["create"], resource: "export_artifact" }],
    surfaces: [
      { operationId: "createExport", type: "api" },
      { command: "exports create", type: "cli" },
      {
        id: exportToolSurfaceIds.createMarkdownExport,
        toolName: exportToolSurfaceNames.createMarkdownExport,
        type: "tool",
      },
    ],
    tool: {
      id: exportToolSurfaceIds.createMarkdownExport,
      toolName: exportToolSurfaceNames.createMarkdownExport,
    },
  }),
  defineAction({
    auditExpectations: [
      {
        action: exportAuditActions.completed,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [exportAuditRecorderPath],
          servicePaths: [exportServicePath],
          tests: [
            { kind: "rollback", path: exportIntegrationTestPath },
            { kind: "unit", path: exportUnitTestPath },
          ],
        },
      },
    ],
    id: "exports.complete",
    kind: "mutation",
    owner: "@repo/exports",
    requiredPermissions: [{ permissions: ["update"], resource: "export_artifact" }],
    surfaces: [
      { operationId: "completeExport", type: "api" },
      { command: "exports complete", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      {
        action: exportAuditActions.failed,
        outcomes: ["failure"],
        proof: {
          auditRecorderPaths: [exportAuditRecorderPath],
          servicePaths: [exportServicePath],
          tests: [
            { kind: "rollback", path: exportIntegrationTestPath },
            { kind: "unit", path: exportUnitTestPath },
          ],
        },
      },
    ],
    id: "exports.fail",
    kind: "mutation",
    owner: "@repo/exports",
    requiredPermissions: [{ permissions: ["update"], resource: "export_artifact" }],
    surfaces: [
      { operationId: "failExport", type: "api" },
      { command: "exports fail", type: "cli" },
    ],
  }),
  defineAction({
    id: "exports.get",
    journeyRequirements: [{ journeyId: "exports.markdown", mode: "api-live" }],
    kind: "query",
    owner: "@repo/exports",
    requiredPermissions: [{ permissions: ["read"], resource: "export_artifact" }],
    surfaces: [
      { operationId: "getExport", type: "api" },
      { command: "exports get", type: "cli" },
    ],
  }),
  defineAction({
    id: "exports.list",
    journeyRequirements: [{ journeyId: "exports.markdown", mode: "api-live" }],
    kind: "query",
    owner: "@repo/exports",
    requiredPermissions: [{ permissions: ["read"], resource: "export_artifact" }],
    surfaces: [
      { operationId: "listExports", type: "api" },
      { command: "exports list", type: "cli" },
    ],
  }),
] satisfies readonly ActionDefinition[]
