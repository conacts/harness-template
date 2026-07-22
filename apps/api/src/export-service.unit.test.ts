import { createExportSourceResourceValidator } from "@repo/exports"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createApiExportsCoreService, createApiExportsService } from "./export-service.js"

describe("API export service composition", () => {
  it("constructs the core tool service and HTTP adapter from the shared source validator", async () => {
    const sourceResources = createExportSourceResourceValidator()
    const core = createApiExportsCoreService({ sourceResources })
    const api = createApiExportsService({ sourceResources })

    await expect(Effect.runPromise(core.checkHealthEffect())).resolves.toEqual({
      ok: true,
      packageName: "@repo/exports",
    })
    expect(api.createExportEffect).toBeTypeOf("function")
  })
})
