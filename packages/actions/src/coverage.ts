import { Effect } from "effect"

import type { ActionDefinition } from "./action.js"
import { ActionCoverageError } from "./errors.js"
import type { ActionStructuredSurfaceReference, ActionSurfaceReference } from "./vocabulary.js"

export type ActionCoverageCatalog = {
  readonly apiOperationIds?: readonly string[]
  readonly cliCommands?: readonly string[]
  readonly cronJobIds?: readonly string[]
  readonly harnessCommands?: readonly string[]
  readonly journeyIds?: readonly string[]
  readonly sdkMethods?: readonly string[]
  readonly toolIds?: readonly string[]
  readonly toolNames?: readonly string[]
  readonly workflowIds?: readonly string[]
}

export type ActionCoverageSummary = {
  readonly checkedJourneyRequirementCount: number
  readonly checkedSurfaceReferenceCount: number
  readonly journeyRequirementCount: number
  readonly surfaceReferenceCount: number
  readonly uncheckedJourneyRequirementCount: number
  readonly uncheckedSurfaceReferenceCount: number
}

export type CheckActionCoverageInput = {
  readonly actions: readonly ActionDefinition[]
  readonly catalog: ActionCoverageCatalog
}

type CoverageCheckStatus = "checked" | "unchecked"

export const checkActionCoverageEffect = Effect.fn("actions.coverage.check")(function* (
  input: CheckActionCoverageInput
) {
  const summary = createEmptyCoverageSummary()

  for (const action of input.actions) {
    for (const surface of action.surfaces) {
      const status = yield* checkSurfaceReferenceCoverageEffect({
        actionId: action.id,
        catalog: input.catalog,
        surface,
      })

      recordSurfaceReferenceStatus(summary, status)
    }

    for (const requirement of action.journeyRequirements) {
      const status = yield* checkOptionalReferenceEffect({
        actionId: action.id,
        allowedReferences: input.catalog.journeyIds,
        reference: requirement.journeyId,
        referenceType: "journey",
      })

      recordJourneyRequirementStatus(summary, status)
    }
  }

  return summary
})

const checkSurfaceReferenceCoverageEffect = Effect.fn("actions.coverage.checkSurfaceReference")(
  function* (input: {
    readonly actionId: string
    readonly catalog: ActionCoverageCatalog
    readonly surface: ActionSurfaceReference
  }) {
    if (typeof input.surface === "string") {
      return "unchecked" satisfies CoverageCheckStatus
    }

    return yield* checkStructuredSurfaceReferenceCoverageEffect({
      actionId: input.actionId,
      catalog: input.catalog,
      surface: input.surface,
    })
  }
)

const checkStructuredSurfaceReferenceCoverageEffect = Effect.fn(
  "actions.coverage.checkStructuredSurfaceReference"
)(function* (input: {
  readonly actionId: string
  readonly catalog: ActionCoverageCatalog
  readonly surface: ActionStructuredSurfaceReference
}) {
  switch (input.surface.type) {
    case "api":
      return yield* checkOptionalReferenceEffect({
        actionId: input.actionId,
        allowedReferences: input.catalog.apiOperationIds,
        reference: input.surface.operationId,
        referenceType: "api operation",
      })

    case "cli":
      return yield* checkOptionalReferenceEffect({
        actionId: input.actionId,
        allowedReferences: input.catalog.cliCommands,
        reference: input.surface.command,
        referenceType: "cli command",
      })

    case "sdk":
      return yield* checkOptionalReferenceEffect({
        actionId: input.actionId,
        allowedReferences: input.catalog.sdkMethods,
        reference: input.surface.method,
        referenceType: "sdk method",
      })

    case "harness":
      return yield* checkOptionalReferenceEffect({
        actionId: input.actionId,
        allowedReferences: input.catalog.harnessCommands,
        reference: input.surface.command,
        referenceType: "harness command",
      })

    case "tool":
      return yield* checkToolSurfaceCoverageEffect({
        actionId: input.actionId,
        catalog: input.catalog,
        id: input.surface.id,
        toolName: input.surface.toolName,
      })

    case "workflow":
      return yield* checkOptionalReferenceEffect({
        actionId: input.actionId,
        allowedReferences: input.catalog.workflowIds,
        reference: input.surface.workflowId,
        referenceType: "workflow",
      })

    case "cron":
      return yield* checkOptionalReferenceEffect({
        actionId: input.actionId,
        allowedReferences: input.catalog.cronJobIds,
        reference: input.surface.jobId,
        referenceType: "cron job",
      })
  }

  return assertUnhandledStructuredSurface(input.surface)
})

const checkToolSurfaceCoverageEffect = Effect.fn("actions.coverage.checkToolSurface")(
  function* (input: {
    readonly actionId: string
    readonly catalog: ActionCoverageCatalog
    readonly id: string
    readonly toolName: string
  }) {
    const idStatus = yield* checkOptionalReferenceEffect({
      actionId: input.actionId,
      allowedReferences: input.catalog.toolIds,
      reference: input.id,
      referenceType: "tool id",
    })
    const nameStatus = yield* checkOptionalReferenceEffect({
      actionId: input.actionId,
      allowedReferences: input.catalog.toolNames,
      reference: input.toolName,
      referenceType: "tool name",
    })

    if (idStatus === "checked" || nameStatus === "checked") {
      return "checked" satisfies CoverageCheckStatus
    }

    return "unchecked" satisfies CoverageCheckStatus
  }
)

const checkOptionalReferenceEffect = Effect.fn("actions.coverage.checkOptionalReference")(
  function* (input: {
    readonly actionId: string
    readonly allowedReferences?: readonly string[]
    readonly reference: string
    readonly referenceType: string
  }) {
    if (input.allowedReferences === undefined) {
      return "unchecked" satisfies CoverageCheckStatus
    }

    if (input.allowedReferences.includes(input.reference)) {
      return "checked" satisfies CoverageCheckStatus
    }

    return yield* Effect.fail(
      new ActionCoverageError({
        actionId: input.actionId,
        reason: `${input.referenceType} reference is not present in the coverage catalog`,
        reference: input.reference,
        referenceType: input.referenceType,
      })
    )
  }
)

function createEmptyCoverageSummary(): MutableActionCoverageSummary {
  return {
    checkedJourneyRequirementCount: 0,
    checkedSurfaceReferenceCount: 0,
    journeyRequirementCount: 0,
    surfaceReferenceCount: 0,
    uncheckedJourneyRequirementCount: 0,
    uncheckedSurfaceReferenceCount: 0,
  }
}

function recordSurfaceReferenceStatus(
  summary: MutableActionCoverageSummary,
  status: CoverageCheckStatus
): void {
  summary.surfaceReferenceCount += 1

  if (status === "checked") {
    summary.checkedSurfaceReferenceCount += 1
  } else {
    summary.uncheckedSurfaceReferenceCount += 1
  }
}

function recordJourneyRequirementStatus(
  summary: MutableActionCoverageSummary,
  status: CoverageCheckStatus
): void {
  summary.journeyRequirementCount += 1

  if (status === "checked") {
    summary.checkedJourneyRequirementCount += 1
  } else {
    summary.uncheckedJourneyRequirementCount += 1
  }
}

function assertUnhandledStructuredSurface(surface: never): never {
  return surface
}

type MutableActionCoverageSummary = {
  checkedJourneyRequirementCount: number
  checkedSurfaceReferenceCount: number
  journeyRequirementCount: number
  surfaceReferenceCount: number
  uncheckedJourneyRequirementCount: number
  uncheckedSurfaceReferenceCount: number
}
