import { Effect } from "effect"

import { ExampleScenarioNotFoundError } from "./errors.js"
import type {
  ArtifactWorkflowExampleScenario,
  ArtifactWorkflowExampleScenarioError,
  CreateArtifactWorkflowExampleScenarioOptions,
} from "./scenarios/index.js"
import { createArtifactWorkflowExampleScenarioEffect } from "./scenarios/index.js"

export const examplePackageStatus = "incubating"

export const exampleScenarioNames = ["artifact-workflow"] as const

export type ExampleScenarioName = (typeof exampleScenarioNames)[number]

export const defaultExampleScenarioName = "artifact-workflow" satisfies ExampleScenarioName

export type ExampleScenarioDefinition = {
  readonly description: string
  readonly name: ExampleScenarioName
  readonly title: string
}

export const exampleScenarioDefinitions = [
  {
    description:
      "Organization, workspace, parsed document, supported evidence claim, export artifact, and optional chat/agent trail.",
    name: "artifact-workflow",
    title: "Artifact Workflow",
  },
] as const satisfies readonly ExampleScenarioDefinition[]

export type ExampleScenario = ArtifactWorkflowExampleScenario

export type CreateExampleScenarioOptions = {
  readonly artifactWorkflow?: CreateArtifactWorkflowExampleScenarioOptions
  readonly name?: string
}

export function isExampleScenarioName(value: string): value is ExampleScenarioName {
  return exampleScenarioNames.some((scenarioName) => scenarioName === value)
}

export function getExampleScenarioDefinition(name: string): ExampleScenarioDefinition | null {
  return (
    exampleScenarioDefinitions.find((scenarioDefinition) => scenarioDefinition.name === name) ??
    null
  )
}

export function createExampleScenarioEffect(
  input: CreateExampleScenarioOptions = {}
): Effect.Effect<
  ExampleScenario,
  ArtifactWorkflowExampleScenarioError | ExampleScenarioNotFoundError
> {
  const scenarioName = input.name ?? defaultExampleScenarioName

  if (scenarioName === "artifact-workflow") {
    return createArtifactWorkflowExampleScenarioEffect(input.artifactWorkflow)
  }

  return Effect.fail(
    new ExampleScenarioNotFoundError({
      scenarioName,
    })
  )
}
