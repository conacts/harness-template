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
})
