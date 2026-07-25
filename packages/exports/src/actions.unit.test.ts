import { createActionAuditProofReportEffect } from "@repo/actions"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { exportToolSurfaceIds, exportToolSurfaceNames } from "./action-surfaces.js"
import { exportActionManifest } from "./actions.js"
import { createMarkdownExportToolDescriptor } from "./tools/index.js"

describe("export action manifest", () => {
  it("links exports.create to the concrete markdown export tool surface", () => {
    const createExportAction = exportActionManifest.find((action) => action.id === "exports.create")

    expect(createExportAction?.tool).toEqual({
      id: createMarkdownExportToolDescriptor.id,
      toolName: createMarkdownExportToolDescriptor.toolName,
    })
    expect(createExportAction?.surfaces).toContainEqual({
      id: exportToolSurfaceIds.createMarkdownExport,
      toolName: exportToolSurfaceNames.createMarkdownExport,
      type: "tool",
    })
    expect(createMarkdownExportToolDescriptor).toMatchObject({
      id: exportToolSurfaceIds.createMarkdownExport,
      toolName: exportToolSurfaceNames.createMarkdownExport,
    })
  })

  it("keeps the package audit expectations linked to source proof", async () => {
    const report = await Effect.runPromise(
      createActionAuditProofReportEffect({
        actions: exportActionManifest,
        availablePaths: [
          "packages/exports/src/audit/recorders.ts",
          "packages/exports/src/service.int.test.ts",
          "packages/exports/src/service.unit.test.ts",
          "packages/exports/src/service/factory.ts",
        ],
      })
    )

    expect(
      report.entries.map(({ actionId, auditAction, status }) => ({
        actionId,
        auditAction,
        status,
      }))
    ).toEqual([
      {
        actionId: "exports.create",
        auditAction: "export.created",
        status: "rollback-proven",
      },
      {
        actionId: "exports.create",
        auditAction: "export.completed",
        status: "rollback-proven",
      },
      {
        actionId: "exports.complete",
        auditAction: "export.completed",
        status: "rollback-proven",
      },
      {
        actionId: "exports.fail",
        auditAction: "export.failed",
        status: "rollback-proven",
      },
    ])
  })
})
