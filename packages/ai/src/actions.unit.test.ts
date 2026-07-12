import { describe, expect, it } from "vitest"

import { aiSdkSurfaceMethods } from "./action-surfaces.js"
import { aiActionManifest } from "./actions.js"

describe("AI action manifest", () => {
  it("links object generation to the exported service method", () => {
    const objectGenerationAction = aiActionManifest.find(
      (action) => action.id === "ai.generation.object.generate"
    )

    expect(objectGenerationAction).toBeDefined()
    expect(objectGenerationAction?.surfaces).toEqual([
      { method: aiSdkSurfaceMethods.generateObject, type: "sdk" },
    ])
    expect(objectGenerationAction?.visibility).toBe("public")
  })
})
