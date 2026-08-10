import type { ExampleDefinition } from "../../examples.js"

export const artifactWorkflowExampleName = "artifact-workflow"

export const artifactWorkflowExampleDate = new Date("2026-01-01T00:00:00.000Z")

export const artifactWorkflowExampleDefinition = {
  description:
    "Organization, workspace, parsed document, supported evidence claim, export artifact, and optional chat/agent trail.",
  name: artifactWorkflowExampleName,
  title: "Artifact Workflow",
} as const satisfies ExampleDefinition
