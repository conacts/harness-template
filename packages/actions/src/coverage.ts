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

export type ActionRequiredCliCommandCoverage = {
  readonly commands: readonly string[]
  readonly owner: string
}

export type ActionRequiredJourneyCoverage = {
  readonly journeyIds: readonly string[]
  readonly owner: string
}

export type ActionIntentionalCliAbsence = {
  readonly owner: string
  readonly reason: string
}

export type ActionCoverageCatalog = {
  readonly apiOperationIds?: readonly string[]
  readonly cliCommands?: readonly string[]
  readonly cronJobIds?: readonly string[]
  readonly harnessCommands?: readonly string[]
  readonly intentionalCliAbsences?: readonly ActionIntentionalCliAbsence[]
  readonly journeyIds?: readonly string[]
  readonly requiredApiOperationIdsByOwner?: readonly ActionRequiredApiOperationCoverage[]
  readonly requiredCliCommandsByOwner?: readonly ActionRequiredCliCommandCoverage[]
  readonly requiredJourneyIdsByOwner?: readonly ActionRequiredJourneyCoverage[]
  readonly sdkMethods?: readonly string[]
  readonly tools?: readonly ActionToolLink[]
  readonly toolIds?: readonly string[]
  readonly toolNames?: readonly string[]
  readonly workflowIds?: readonly string[]
}

export type ActionCoverageSummary = {
  readonly checkedJourneyRequirementCount: number
  readonly checkedRequiredApiOperationCount: number
  readonly checkedRequiredCliCommandCount: number
  readonly checkedRequiredJourneyCount: number
  readonly checkedSurfaceReferenceCount: number
  readonly intentionalCliAbsences: readonly ActionIntentionalCliAbsence[]
  readonly journeyRequirementCount: number
  readonly requiredApiOperationCount: number
  readonly requiredCliCommandCount: number
  readonly requiredJourneyCount: number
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
  yield* checkIntentionalCliAbsenceCoverageEffect({
    actions: input.actions,
    catalog: input.catalog,
    summary,
  })
  yield* checkRequiredCliCommandCoverageEffect({
    actions: input.actions,
    catalog: input.catalog,
    summary,
  })
  yield* checkRequiredJourneyCoverageEffect({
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

const checkRequiredCliCommandCoverageEffect = Effect.fn(
  "actions.coverage.checkRequiredCliCommandCoverage"
)(function* (input: {
  readonly actions: readonly ActionDefinition[]
  readonly catalog: ActionCoverageCatalog
  readonly summary: MutableActionCoverageSummary
}) {
  const requirements = input.catalog.requiredCliCommandsByOwner ?? []

  if (requirements.length === 0) {
    return
  }

  const commandsByOwner = createPublicCliCommandsByOwner(input.actions)

  for (const requirement of requirements) {
    const declaredCommands = commandsByOwner.get(requirement.owner) ?? new Set<string>()

    for (const command of requirement.commands) {
      input.summary.requiredCliCommandCount += 1

      if (declaredCommands.has(command)) {
        input.summary.checkedRequiredCliCommandCount += 1
        continue
      }

      return yield* Effect.fail(
        new ActionRequiredCoverageError({
          owner: requirement.owner,
          reason: "required cli command is not declared by an action owned by this package",
          reference: command,
          referenceType: "cli command",
        })
      )
    }
  }
})

const checkIntentionalCliAbsenceCoverageEffect = Effect.fn(
  "actions.coverage.checkIntentionalCliAbsenceCoverage"
)(function* (input: {
  readonly actions: readonly ActionDefinition[]
  readonly catalog: ActionCoverageCatalog
  readonly summary: MutableActionCoverageSummary
}) {
  const absences = input.catalog.intentionalCliAbsences ?? []
  const publicActionOwners = new Set(
    input.actions.filter((action) => action.visibility === "public").map((action) => action.owner)
  )
  const publicCliSurfaceOwners = createPublicCliSurfaceOwners(input.actions)
  const registeredCliOwners = new Set(
    (input.catalog.requiredCliCommandsByOwner ?? [])
      .filter((requirement) => requirement.commands.length > 0)
      .map((requirement) => requirement.owner)
  )

  for (const absence of absences) {
    if (!publicActionOwners.has(absence.owner)) {
      return yield* failIntentionalCliAbsenceEffect(
        absence.owner,
        "intentional CLI absence does not match an owner with public actions"
      )
    }

    if (registeredCliOwners.has(absence.owner)) {
      return yield* failIntentionalCliAbsenceEffect(
        absence.owner,
        "registered CLI commands contradict the intentional CLI absence"
      )
    }

    if (publicCliSurfaceOwners.has(absence.owner)) {
      return yield* failIntentionalCliAbsenceEffect(
        absence.owner,
        "public action CLI surfaces contradict the intentional CLI absence"
      )
    }

    input.summary.intentionalCliAbsences.push(absence)
  }
})

function failIntentionalCliAbsenceEffect(owner: string, reason: string) {
  return Effect.fail(
    new ActionRequiredCoverageError({
      owner,
      reason,
      reference: owner,
      referenceType: "intentional cli absence",
    })
  )
}

const checkRequiredJourneyCoverageEffect = Effect.fn(
  "actions.coverage.checkRequiredJourneyCoverage"
)(function* (input: {
  readonly actions: readonly ActionDefinition[]
  readonly catalog: ActionCoverageCatalog
  readonly summary: MutableActionCoverageSummary
}) {
  const requirements = input.catalog.requiredJourneyIdsByOwner ?? []

  if (requirements.length === 0) {
    return
  }

  const journeyIdsByOwner = createPublicJourneyIdsByOwner(input.actions)

  for (const requirement of requirements) {
    const declaredJourneyIds = journeyIdsByOwner.get(requirement.owner) ?? new Set<string>()

    for (const journeyId of requirement.journeyIds) {
      input.summary.requiredJourneyCount += 1

      if (declaredJourneyIds.has(journeyId)) {
        input.summary.checkedRequiredJourneyCount += 1
        continue
      }

      return yield* Effect.fail(
        new ActionRequiredCoverageError({
          owner: requirement.owner,
          reason: "required journey is not declared by an action owned by this package",
          reference: journeyId,
          referenceType: "journey",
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

function createPublicCliCommandsByOwner(
  actions: readonly ActionDefinition[]
): Map<string, Set<string>> {
  const commandsByOwner = new Map<string, Set<string>>()

  for (const action of actions) {
    if (action.visibility !== "public") {
      continue
    }

    const commands = getOrCreateReferenceSet(commandsByOwner, action.owner)

    for (const surface of action.surfaces) {
      if (typeof surface !== "string" && surface.type === "cli") {
        commands.add(surface.command)
      }
    }
  }

  return commandsByOwner
}

function createPublicCliSurfaceOwners(actions: readonly ActionDefinition[]): Set<string> {
  const owners = new Set<string>()

  for (const action of actions) {
    if (action.visibility !== "public") {
      continue
    }

    if (
      action.surfaces.some(
        (surface) => surface === "cli" || (typeof surface !== "string" && surface.type === "cli")
      )
    ) {
      owners.add(action.owner)
    }
  }

  return owners
}

function createPublicJourneyIdsByOwner(
  actions: readonly ActionDefinition[]
): Map<string, Set<string>> {
  const journeyIdsByOwner = new Map<string, Set<string>>()

  for (const action of actions) {
    if (action.visibility !== "public") {
      continue
    }

    const journeyIds = getOrCreateReferenceSet(journeyIdsByOwner, action.owner)

    for (const requirement of action.journeyRequirements) {
      journeyIds.add(requirement.journeyId)
    }
  }

  return journeyIdsByOwner
}

function getOrCreateOperationIdSet(
  operationIdsByOwner: Map<string, Set<string>>,
  owner: string
): Set<string> {
  return getOrCreateReferenceSet(operationIdsByOwner, owner)
}

function getOrCreateReferenceSet(
  referencesByOwner: Map<string, Set<string>>,
  owner: string
): Set<string> {
  const existing = referencesByOwner.get(owner)

  if (existing !== undefined) {
    return existing
  }

  const references = new Set<string>()
  referencesByOwner.set(owner, references)
  return references
}

function createEmptyCoverageSummary(): MutableActionCoverageSummary {
  return {
    checkedJourneyRequirementCount: 0,
    checkedRequiredApiOperationCount: 0,
    checkedRequiredCliCommandCount: 0,
    checkedRequiredJourneyCount: 0,
    checkedSurfaceReferenceCount: 0,
    intentionalCliAbsences: [],
    journeyRequirementCount: 0,
    requiredApiOperationCount: 0,
    requiredCliCommandCount: 0,
    requiredJourneyCount: 0,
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
  checkedRequiredCliCommandCount: number
  checkedRequiredJourneyCount: number
  checkedSurfaceReferenceCount: number
  intentionalCliAbsences: ActionIntentionalCliAbsence[]
  journeyRequirementCount: number
  requiredApiOperationCount: number
  requiredCliCommandCount: number
  requiredJourneyCount: number
  surfaceReferenceCount: number
  uncheckedJourneyRequirementCount: number
  uncheckedSurfaceReferenceCount: number
}
