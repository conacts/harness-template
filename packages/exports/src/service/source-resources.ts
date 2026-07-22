import { Effect } from "effect"

import type { ExportAccessAuthorizationInput, ExportSourceResourceInput } from "./types.js"
import {
  ExportSourceResourceNotFoundError,
  ExportSourceResourceValidationError,
  type ExportsServiceError,
} from "../errors.js"

export const resolvableExportSourceResourceTypes = [
  "agent_artifact",
  "agent_run",
  "document",
  "evidence_claim",
] as const

export type ExportSourceResourceReaderInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly workspaceId: string | null
}

export type ExportSourceResourceTarget = {
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export type ExportSourceResourceReader = (
  input: ExportSourceResourceReaderInput
) => Effect.Effect<ExportSourceResourceTarget | null, unknown>

export type ExportSourceResourceValidator = {
  readonly validateEffect: (
    input: ExportSourceResourceValidationInput
  ) => Effect.Effect<void, ExportsServiceError>
}

export type ExportSourceResourceValidationInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly organizationId: string
  readonly sourceResource: ExportSourceResourceInput
  readonly workspaceId: string | null
}

export type CreateExportSourceResourceValidatorOptions = {
  readonly agentArtifact?: ExportSourceResourceReader
  readonly agentRun?: ExportSourceResourceReader
  readonly document?: ExportSourceResourceReader
  readonly evidenceClaim?: ExportSourceResourceReader
}

export function createExportSourceResourceValidator(
  options: CreateExportSourceResourceValidatorOptions = {}
): ExportSourceResourceValidator {
  const validateEffect = Effect.fn("exports.sourceResources.validate")(function* (
    input: ExportSourceResourceValidationInput
  ) {
    if (!isResolvableResourceType(input.sourceResource.type)) {
      return
    }

    const reader = selectReader(options, input.sourceResource.type)

    if (!reader) {
      return yield* Effect.fail(
        new ExportSourceResourceValidationError({
          cause: new Error(`No owner reader is configured for ${input.sourceResource.type}.`),
          operation: "resolveOwnerReader",
          resourceType: input.sourceResource.type,
        })
      )
    }

    const target = yield* reader({
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceId: input.sourceResource.id,
      resourceType: input.sourceResource.type,
      workspaceId: input.workspaceId,
    }).pipe(
      Effect.mapError(
        (cause) =>
          new ExportSourceResourceValidationError({
            cause,
            operation: "readOwnerResource",
            resourceType: input.sourceResource.type,
          })
      )
    )

    if (!target || !matchesExpectedScope(target, input)) {
      return yield* Effect.fail(
        new ExportSourceResourceNotFoundError({ resourceType: input.sourceResource.type })
      )
    }
  })

  return { validateEffect }
}

function selectReader(
  options: CreateExportSourceResourceValidatorOptions,
  resourceType: (typeof resolvableExportSourceResourceTypes)[number]
): ExportSourceResourceReader | undefined {
  switch (resourceType) {
    case "agent_artifact":
      return options.agentArtifact
    case "agent_run":
      return options.agentRun
    case "document":
      return options.document
    case "evidence_claim":
      return options.evidenceClaim
  }
}

function isResolvableResourceType(
  resourceType: string
): resourceType is (typeof resolvableExportSourceResourceTypes)[number] {
  return resolvableExportSourceResourceTypes.some((candidate) => candidate === resourceType)
}

function matchesExpectedScope(
  target: ExportSourceResourceTarget,
  expected: Pick<ExportSourceResourceValidationInput, "organizationId" | "workspaceId">
): boolean {
  if (target.organizationId !== expected.organizationId) {
    return false
  }

  return !("workspaceId" in target) || target.workspaceId === expected.workspaceId
}
