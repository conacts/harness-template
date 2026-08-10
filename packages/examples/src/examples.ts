import { Effect } from "effect"

import { ExampleNotFoundError } from "./errors.js"
import {
  createArtifactWorkflowExampleEffect,
  createReferenceOrganizationExampleEffect,
  type ArtifactWorkflowExample,
  type ArtifactWorkflowExampleError,
  type CreateArtifactWorkflowExampleOptions,
  type CreateReferenceOrganizationExampleOptions,
  type ReferenceOrganizationExample,
} from "./scenarios/index.js"
import { artifactWorkflowExampleDefinition } from "./scenarios/artifact-workflow/definition.js"
import { referenceOrganizationExampleDefinition } from "./scenarios/reference-organization/definition.js"

export const examplePackageStatus = "incubating"

export type ExampleDefinition<Name extends string = string> = {
  readonly description: string
  readonly name: Name
  readonly title: string
}

export type Example = ArtifactWorkflowExample | ReferenceOrganizationExample

export type CreateExampleOptions = {
  readonly artifactWorkflow?: CreateArtifactWorkflowExampleOptions
  readonly name?: string
  readonly referenceOrganization?: CreateReferenceOrganizationExampleOptions
}

type ExampleCatalogEntry = {
  readonly createEffect: (
    input: CreateExampleOptions
  ) => Effect.Effect<Example, ArtifactWorkflowExampleError>
  readonly definition: ExampleDefinition
}

const exampleCatalog = defineExampleCatalog([
  {
    createEffect: (input) => createArtifactWorkflowExampleEffect(input.artifactWorkflow),
    definition: artifactWorkflowExampleDefinition,
  },
  {
    createEffect: (input) => createReferenceOrganizationExampleEffect(input.referenceOrganization),
    definition: referenceOrganizationExampleDefinition,
  },
])

export type ExampleName = (typeof exampleCatalog)[number]["definition"]["name"]

export const exampleNames: readonly ExampleName[] = exampleCatalog.map(
  (entry) => entry.definition.name
)

export const defaultExampleName = exampleCatalog[0].definition.name

export const exampleDefinitions: readonly ExampleDefinition[] = exampleCatalog.map(
  (entry) => entry.definition
)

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
  const entry = exampleCatalog.find((catalogEntry) => catalogEntry.definition.name === exampleName)

  if (entry) {
    return entry.createEffect(input)
  }

  return Effect.fail(
    new ExampleNotFoundError({
      exampleName,
    })
  )
}

function defineExampleCatalog<const Entries extends readonly ExampleCatalogEntry[]>(
  entries: Entries
): Entries {
  return entries
}
