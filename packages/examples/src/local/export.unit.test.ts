import { describe, expect, it } from "vitest"

import {
  cleanupArtifactWorkflowExampleEffect,
  createArtifactWorkflowMaterializerTargetEffect,
  exampleMaterializationProjectionSchema,
  materializeArtifactWorkflowExampleEffect,
  projectResolvedExampleForMaterializationEffect,
} from "@repo/examples/local"

describe("@repo/examples/local export", () => {
  it("exposes the deliberate local materialize, project, and cleanup adapter", () => {
    expect(createArtifactWorkflowMaterializerTargetEffect).toBeTypeOf("function")
    expect(materializeArtifactWorkflowExampleEffect).toBeTypeOf("function")
    expect(projectResolvedExampleForMaterializationEffect).toBeTypeOf("function")
    expect(cleanupArtifactWorkflowExampleEffect).toBeTypeOf("function")
    expect(exampleMaterializationProjectionSchema).toBeDefined()
  })
})
