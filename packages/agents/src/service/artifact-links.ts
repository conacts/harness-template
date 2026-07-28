import { Effect } from "effect"

import type { AgentAccessAuthorizationInput } from "../agents.js"
import {
  AgentsArtifactLinkNotFoundError,
  AgentsArtifactLinkValidationError,
  type AgentsServiceError,
} from "../errors.js"

export const resolvableAgentArtifactResourceTypes = [
  "document",
  "export_artifact",
  "storage_object",
] as const

export type AgentArtifactLinkReaderInput = {
  readonly authorization: AgentAccessAuthorizationInput
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly workspaceId: string | null
}

export type AgentArtifactLinkTarget = {
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export type AgentArtifactLinkReader = (
  input: AgentArtifactLinkReaderInput
) => Effect.Effect<AgentArtifactLinkTarget | null, unknown>

export type AgentArtifactLinkValidator = {
  readonly validateEffect: (
    input: AgentArtifactLinkValidationInput
  ) => Effect.Effect<void, AgentsServiceError>
}

export type AgentArtifactLinkValidationInput = {
  readonly authorization: AgentAccessAuthorizationInput
  readonly documentId?: string | null
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId: string | null
}

export type CreateAgentArtifactLinkValidatorOptions = {
  readonly document?: AgentArtifactLinkReader
  readonly exportArtifact?: AgentArtifactLinkReader
  readonly storageObject?: AgentArtifactLinkReader
}

export function createAgentArtifactLinkValidator(
  options: CreateAgentArtifactLinkValidatorOptions = {}
): AgentArtifactLinkValidator {
  const validateEffect = Effect.fn("agents.artifactLinks.validate")(function* (
    input: AgentArtifactLinkValidationInput
  ) {
    const links = collectResolvableLinks(input)

    for (const link of links) {
      const reader = selectReader(options, link.resourceType)

      if (!reader) {
        return yield* Effect.fail(
          new AgentsArtifactLinkValidationError({
            cause: new Error(`No owner reader is configured for ${link.resourceType}.`),
            operation: "resolveOwnerReader",
            resourceType: link.resourceType,
          })
        )
      }

      const target = yield* reader({
        authorization: input.authorization,
        organizationId: input.organizationId,
        resourceId: link.resourceId,
        resourceType: link.resourceType,
        workspaceId: input.workspaceId,
      }).pipe(
        Effect.mapError(
          (cause) =>
            new AgentsArtifactLinkValidationError({
              cause,
              operation: "readOwnerResource",
              resourceType: link.resourceType,
            })
        )
      )

      if (!target || !matchesExpectedScope(target, input)) {
        return yield* Effect.fail(
          new AgentsArtifactLinkNotFoundError({ resourceType: link.resourceType })
        )
      }
    }
  })

  return { validateEffect }
}

function collectResolvableLinks(input: AgentArtifactLinkValidationInput): readonly {
  readonly resourceId: string
  readonly resourceType: string
}[] {
  const links = new Map<string, { readonly resourceId: string; readonly resourceType: string }>()
  const add = (resourceType: string, resourceId: string) => {
    links.set(`${resourceType}:${resourceId}`, { resourceId, resourceType })
  }

  if (isResolvableResourceType(input.resourceType)) {
    add(input.resourceType, input.resourceId)
  }

  if (input.documentId !== null && input.documentId !== undefined && input.documentId.length > 0) {
    add("document", input.documentId)
  }

  if (
    input.storageObjectId !== null &&
    input.storageObjectId !== undefined &&
    input.storageObjectId.length > 0
  ) {
    add("storage_object", input.storageObjectId)
  }

  return [...links.values()]
}

function selectReader(
  options: CreateAgentArtifactLinkValidatorOptions,
  resourceType: string
): AgentArtifactLinkReader | undefined {
  switch (resourceType) {
    case "document":
      return options.document
    case "export_artifact":
      return options.exportArtifact
    case "storage_object":
      return options.storageObject
    default:
      return undefined
  }
}

function isResolvableResourceType(
  resourceType: string
): resourceType is (typeof resolvableAgentArtifactResourceTypes)[number] {
  return resolvableAgentArtifactResourceTypes.some((candidate) => candidate === resourceType)
}

function matchesExpectedScope(
  target: AgentArtifactLinkTarget,
  expected: Pick<AgentArtifactLinkValidationInput, "organizationId" | "workspaceId">
): boolean {
  if (target.organizationId !== expected.organizationId) {
    return false
  }

  return !("workspaceId" in target) || target.workspaceId === expected.workspaceId
}
