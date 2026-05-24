import { Effect } from "effect"

import type { ActionDefinition } from "./action.js"
import { ActionCoverageError, ActionRequiredCoverageError } from "./errors.js"
import type {
  ActionStructuredSurfaceReference,
  ActionSurfaceReference,
  ActionToolLink,
} from "./vocabulary.js"

export type ActionRequiredApiOperationCoverage = {
  readonly operationIds: readonly string[]
  readonly owner: string
}

export type ActionCoverageCatalog = {
  readonly apiOperationIds?: readonly string[]
  readonly cliCommands?: readonly string[]
  readonly cronJobIds?: readonly string[]
  readonly harnessCommands?: readonly string[]
  readonly journeyIds?: readonly string[]
  readonly requiredApiOperationIdsByOwner?: readonly ActionRequiredApiOperationCoverage[]
  readonly sdkMethods?: readonly string[]
  readonly tools?: readonly ActionToolLink[]
  readonly toolIds?: readonly string[]
  readonly toolNames?: readonly string[]
  readonly workflowIds?: readonly string[]
}

export type ActionCoverageSummary = {
  readonly checkedJourneyRequirementCount: number
  readonly checkedRequiredApiOperationCount: number
  readonly checkedSurfaceReferenceCount: number
  readonly journeyRequirementCount: number
  readonly requiredApiOperationCount: number
  readonly surfaceReferenceCount: number
  readonly uncheckedJourneyRequirementCount: number
  readonly uncheckedSurfaceReferenceCount: number
}

export type CheckActionCoverageInput = {
  readonly actions: readonly ActionDefinition[]
  readonly catalog: ActionCoverageCatalog
}

type CoverageCheckStatus = "checked" | "unchecked"
const checkedCoverageStatus: CoverageCheckStatus = "checked"
const uncheckedCoverageStatus: CoverageCheckStatus = "unchecked"

export const checkActionCoverageEffect = Effect.fn("actions.coverage.check")(function* (
  input: CheckActionCoverageInput
) {
  const summary = createEmptyCoverageSummary()

  for (const action of input.actions) {
    for (const surface of action.surfaces) {
      const status: CoverageCheckStatus = yield* checkSurfaceReferenceCoverageEffect({
        actionId: action.id,
        catalog: input.catalog,
        surface,
      })

      recordSurfaceReferenceStatus(summary, status)
    }

    for (const requirement of action.journeyRequirements) {
      const status: CoverageCheckStatus = yield* checkOptionalReferenceEffect({
        actionId: action.id,
        allowedReferences: input.catalog.journeyIds,
        reference: requirement.journeyId,
        referenceType: "journey",
      })

      recordJourneyRequirementStatus(summary, status)
    }
  }

  yield* checkRequiredApiOperationCoverageEffect({
    actions: input.actions,
    catalog: input.catalog,
    summary,
  })

  return summary
})

const checkSurfaceReferenceCoverageEffect = Effect.fn("actions.coverage.checkSurfaceReference")(
  function* (input: {
    readonly actionId: string
    readonly catalog: ActionCoverageCatalog
    readonly surface: ActionSurfaceReference
  }) {
    if (typeof input.surface === "string") {
      return uncheckedCoverageStatus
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
    if (input.catalog.tools !== undefined) {
      return yield* checkConcreteToolCatalogEffect({
        actionId: input.actionId,
        id: input.id,
        toolName: input.toolName,
        tools: input.catalog.tools,
      })
    }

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
      return checkedCoverageStatus
    }

    return uncheckedCoverageStatus
  }
)

const checkConcreteToolCatalogEffect = Effect.fn("actions.coverage.checkConcreteToolCatalog")(
  function* (input: {
    readonly actionId: string
    readonly id: string
    readonly toolName: string
    readonly tools: readonly ActionToolLink[]
  }) {
    const found = input.tools.some(
      (tool) => tool.id === input.id && tool.toolName === input.toolName
    )

    if (found) {
      return checkedCoverageStatus
    }

    return yield* Effect.fail(
      new ActionCoverageError({
        actionId: input.actionId,
        reason: "tool reference is not present in the coverage catalog",
        reference: createToolReference(input),
        referenceType: "tool",
      })
    )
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
      return uncheckedCoverageStatus
    }

    if (input.allowedReferences.includes(input.reference)) {
      return checkedCoverageStatus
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

function createToolReference(input: { readonly id: string; readonly toolName: string }): string {
  return `${input.id}:${input.toolName}`
}

const checkRequiredApiOperationCoverageEffect = Effect.fn(
  "actions.coverage.checkRequiredApiOperationCoverage"
)(function* (input: {
  readonly actions: readonly ActionDefinition[]
  readonly catalog: ActionCoverageCatalog
  readonly summary: MutableActionCoverageSummary
}) {
  const requirements = input.catalog.requiredApiOperationIdsByOwner ?? []

  if (requirements.length === 0) {
    return
  }

  const operationIdsByOwner = createPublicApiOperationIdsByOwner(input.actions)

  for (const requirement of requirements) {
    const declaredOperationIds = operationIdsByOwner.get(requirement.owner) ?? new Set<string>()

    for (const operationId of requirement.operationIds) {
      input.summary.requiredApiOperationCount += 1

      if (declaredOperationIds.has(operationId)) {
        input.summary.checkedRequiredApiOperationCount += 1
        continue
      }

      return yield* Effect.fail(
        new ActionRequiredCoverageError({
          owner: requirement.owner,
          reason: "required api operation is not declared by an action owned by this package",
          reference: operationId,
          referenceType: "api operation",
        })
      )
    }
  }
})

function createPublicApiOperationIdsByOwner(
  actions: readonly ActionDefinition[]
): Map<string, Set<string>> {
  const operationIdsByOwner = new Map<string, Set<string>>()

  for (const action of actions) {
    if (action.visibility !== "public") {
      continue
    }

    const operationIds = getOrCreateOperationIdSet(operationIdsByOwner, action.owner)

    for (const surface of action.surfaces) {
      if (typeof surface !== "string" && surface.type === "api") {
        operationIds.add(surface.operationId)
      }
    }
  }

  return operationIdsByOwner
}

function getOrCreateOperationIdSet(
  operationIdsByOwner: Map<string, Set<string>>,
  owner: string
): Set<string> {
  const existing = operationIdsByOwner.get(owner)

  if (existing !== undefined) {
    return existing
  }

  const operationIds = new Set<string>()
  operationIdsByOwner.set(owner, operationIds)
  return operationIds
}

function createEmptyCoverageSummary(): MutableActionCoverageSummary {
  return {
    checkedJourneyRequirementCount: 0,
    checkedRequiredApiOperationCount: 0,
    checkedSurfaceReferenceCount: 0,
    journeyRequirementCount: 0,
    requiredApiOperationCount: 0,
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
  checkedRequiredApiOperationCount: number
  checkedSurfaceReferenceCount: number
  journeyRequirementCount: number
  requiredApiOperationCount: number
  surfaceReferenceCount: number
  uncheckedJourneyRequirementCount: number
  uncheckedSurfaceReferenceCount: number
}
