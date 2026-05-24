import { Effect } from "effect"

import { ExampleNotFoundError } from "./errors.js"
import type {
  ArtifactWorkflowExample,
  ArtifactWorkflowExampleError,
  CreateArtifactWorkflowExampleOptions,
} from "./scenarios/index.js"
import { createArtifactWorkflowExampleEffect } from "./scenarios/index.js"

export const examplePackageStatus = "incubating"

export const exampleNames = ["artifact-workflow"] as const

export type ExampleName = (typeof exampleNames)[number]

export const defaultExampleName = "artifact-workflow" satisfies ExampleName

export type ExampleDefinition = {
  readonly description: string
  readonly name: ExampleName
  readonly title: string
}

export const exampleDefinitions = [
  {
    description:
      "Organization, workspace, parsed document, supported evidence claim, export artifact, and optional chat/agent trail.",
    name: "artifact-workflow",
    title: "Artifact Workflow",
  },
] as const satisfies readonly ExampleDefinition[]

export type Example = ArtifactWorkflowExample

export type CreateExampleOptions = {
  readonly artifactWorkflow?: CreateArtifactWorkflowExampleOptions
  readonly name?: string
}

export function isExampleName(value: string): value is ExampleName {
  return exampleNames.some((exampleName) => exampleName === value)
}

export function getExampleDefinition(name: string): ExampleDefinition | null {
  return exampleDefinitions.find((exampleDefinition) => exampleDefinition.name === name) ?? null
}

export function createExampleEffect(
  input: CreateExampleOptions = {}
): Effect.Effect<Example, ArtifactWorkflowExampleError | ExampleNotFoundError> {
  const exampleName = input.name ?? defaultExampleName

  if (exampleName === "artifact-workflow") {
    return createArtifactWorkflowExampleEffect(input.artifactWorkflow)
  }

  return Effect.fail(
    new ExampleNotFoundError({
      exampleName,
    })
  )
}
