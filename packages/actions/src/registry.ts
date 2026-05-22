import { Effect } from "effect"

import { ActionDefinitionError, ActionNotFoundError } from "./errors.js"
import type { ActionDefinition } from "./action.js"
import {
  actionAuditOutcomes,
  actionJourneyModes,
  actionKinds,
  actionSurfaces,
  actionVisibilities,
} from "./vocabulary.js"

export const actionIdPattern =
  /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*)+$/

export const actionOwnerPattern = /^(@repo|apps)\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

const actionAuditEventPattern = actionIdPattern

const actionJourneyIdPattern = /^[a-z][a-z0-9]*(?:[-_.][a-z0-9]+)*$/

const actionMetadataSegmentPattern = /^[a-z][a-z0-9]*(?:[-_:][a-z0-9]+)*$/

const actionToolNamePattern = /^[A-Za-z_$][A-Za-z0-9_$]*$/

const actionAuditOutcomeSet = new Set<string>(actionAuditOutcomes)

const actionJourneyModeSet = new Set<string>(actionJourneyModes)

const actionKindSet = new Set<string>(actionKinds)

const actionSurfaceSet = new Set<string>(actionSurfaces)

const actionVisibilitySet = new Set<string>(actionVisibilities)

export type ActionRegistry = {
  readonly getActionEffect: (
    actionId: string
  ) => Effect.Effect<ActionDefinition, ActionNotFoundError>
  readonly listActionsEffect: () => Effect.Effect<readonly ActionDefinition[]>
}

export type DefineActionRegistryInput = {
  readonly actions: readonly ActionDefinition[]
}

export const defineActionRegistry = Effect.fn("actions.registry.define")(function* (
  input: DefineActionRegistryInput
) {
  yield* validateActionsEffect(input.actions)

  const actionsById = new Map(input.actions.map((action) => [action.id, action]))

  const getActionEffect = Effect.fn("actions.registry.getAction")(function* (actionId: string) {
    const action = actionsById.get(actionId)

    if (!action) {
      return yield* Effect.fail(new ActionNotFoundError({ actionId }))
    }

    return action
  })

  const listActionsEffect = Effect.fn("actions.registry.listActions")(() =>
    Effect.succeed(input.actions)
  )

  return {
    getActionEffect,
    listActionsEffect,
  } satisfies ActionRegistry
})

const validateActionsEffect = Effect.fn("actions.registry.validateActions")(function* (
  actions: readonly ActionDefinition[]
) {
  const seenActionIds = new Set<string>()

  for (const action of actions) {
    yield* validateActionEffect(action)

    if (seenActionIds.has(action.id)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId: action.id,
          reason: "Action ids must be unique.",
        })
      )
    }

    seenActionIds.add(action.id)
  }
})

const validateActionEffect = Effect.fn("actions.registry.validateAction")(function* (
  action: ActionDefinition
) {
  if (!actionIdPattern.test(action.id)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Action id must use lowercase dot-separated segments, for example documents.parse.",
      })
    )
  }

  if (!actionOwnerPattern.test(action.owner)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Action owner must be a package or app id, for example @repo/documents.",
      })
    )
  }

  if (!actionKindSet.has(action.kind)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: `Action kind ${action.kind} is invalid.`,
      })
    )
  }

  if (!actionVisibilitySet.has(action.visibility)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: `Action visibility ${action.visibility} is invalid.`,
      })
    )
  }

  if (action.visibility === "public" && action.surfaces.length === 0) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Public actions must declare at least one invocation surface.",
      })
    )
  }

  yield* validateAuditPolicyEffect(action)

  yield* validateUniqueValuesEffect({
    actionId: action.id,
    label: "Action surfaces",
    values: action.surfaces,
  })

  for (const surface of action.surfaces) {
    if (!actionSurfaceSet.has(surface)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId: action.id,
          reason: `Action surface ${surface} is invalid.`,
        })
      )
    }
  }

  yield* validateToolLinkEffect(action)

  for (const requirement of action.requiredPermissions) {
    yield* validatePermissionRequirementEffect(action.id, requirement)
  }

  for (const expectation of action.auditExpectations) {
    yield* validateAuditExpectationEffect(action.id, expectation)
  }

  for (const requirement of action.journeyRequirements) {
    yield* validateJourneyRequirementEffect(action.id, requirement)
  }
})

const validateAuditPolicyEffect = Effect.fn("actions.registry.validateAuditPolicy")(function* (
  action: ActionDefinition
) {
  if (action.auditOptOutReason !== undefined) {
    if (action.auditOptOutReason.trim().length === 0) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId: action.id,
          reason: "Audit opt-out reason must be a non-empty string.",
        })
      )
    }

    if (action.auditExpectations.length > 0) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId: action.id,
          reason: "Action cannot declare audit expectations and an audit opt-out reason.",
        })
      )
    }
  }

  if (action.kind !== "mutation") {
    return
  }

  if (action.requiredPermissions.length === 0) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Mutation actions must declare permission expectations.",
      })
    )
  }

  if (action.auditExpectations.length === 0 && action.auditOptOutReason === undefined) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason:
          "Mutation actions must declare audit expectations or explicitly opt out with an audit opt-out reason.",
      })
    )
  }
})

const validateToolLinkEffect = Effect.fn("actions.registry.validateToolLink")(function* (
  action: ActionDefinition
) {
  const hasToolSurface = action.surfaces.includes("tool")

  if (hasToolSurface && action.tool === undefined) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Tool-linked actions must reference a tool id and tool name.",
      })
    )
  }

  if (!hasToolSurface && action.tool !== undefined) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Actions with tool metadata must declare the tool invocation surface.",
      })
    )
  }

  if (action.tool === undefined) {
    return
  }

  if (!actionIdPattern.test(action.tool.id)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: `Tool id ${action.tool.id} is invalid.`,
      })
    )
  }

  if (!actionToolNamePattern.test(action.tool.toolName)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: `Tool name ${action.tool.toolName} is invalid.`,
      })
    )
  }
})

const validatePermissionRequirementEffect = Effect.fn(
  "actions.registry.validatePermissionRequirement"
)(function* (actionId: string, requirement: ActionDefinition["requiredPermissions"][number]) {
  if (!actionMetadataSegmentPattern.test(requirement.resource)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId,
        reason: `Permission resource ${requirement.resource} is invalid.`,
      })
    )
  }

  if (requirement.permissions.length === 0) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId,
        reason: `Permission resource ${requirement.resource} must include at least one permission.`,
      })
    )
  }

  yield* validateUniqueValuesEffect({
    actionId,
    label: `Permissions for ${requirement.resource}`,
    values: requirement.permissions,
  })

  for (const permission of requirement.permissions) {
    if (!actionMetadataSegmentPattern.test(permission)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Permission ${permission} is invalid.`,
        })
      )
    }
  }
})

const validateAuditExpectationEffect = Effect.fn("actions.registry.validateAuditExpectation")(
  function* (actionId: string, expectation: ActionDefinition["auditExpectations"][number]) {
    if (!actionAuditEventPattern.test(expectation.action)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit action ${expectation.action} is invalid.`,
        })
      )
    }

    if (
      expectation.resourceType !== undefined &&
      !actionMetadataSegmentPattern.test(expectation.resourceType)
    ) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit resource type ${expectation.resourceType} is invalid.`,
        })
      )
    }

    if (expectation.outcomes !== undefined) {
      if (expectation.outcomes.length === 0) {
        return yield* Effect.fail(
          new ActionDefinitionError({
            actionId,
            reason: `Audit action ${expectation.action} must include at least one outcome when outcomes are declared.`,
          })
        )
      }

      yield* validateUniqueValuesEffect({
        actionId,
        label: `Audit outcomes for ${expectation.action}`,
        values: expectation.outcomes,
      })

      for (const outcome of expectation.outcomes) {
        if (!actionAuditOutcomeSet.has(outcome)) {
          return yield* Effect.fail(
            new ActionDefinitionError({
              actionId,
              reason: `Audit outcome ${outcome} is invalid.`,
            })
          )
        }
      }
    }
  }
)

const validateJourneyRequirementEffect = Effect.fn("actions.registry.validateJourneyRequirement")(
  function* (actionId: string, requirement: ActionDefinition["journeyRequirements"][number]) {
    if (!actionJourneyIdPattern.test(requirement.journeyId)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Journey id ${requirement.journeyId} is invalid.`,
        })
      )
    }

    if (requirement.mode !== undefined && !actionJourneyModeSet.has(requirement.mode)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Journey mode ${requirement.mode} is invalid.`,
        })
      )
    }
  }
)

const validateUniqueValuesEffect = Effect.fn("actions.registry.validateUniqueValues")(
  function* (input: {
    readonly actionId: string
    readonly label: string
    readonly values: readonly string[]
  }) {
    const seenValues = new Set<string>()

    for (const value of input.values) {
      if (seenValues.has(value)) {
        return yield* Effect.fail(
          new ActionDefinitionError({
            actionId: input.actionId,
            reason: `${input.label} must be unique. Duplicate value: ${value}.`,
          })
        )
      }

      seenValues.add(value)
    }
  }
)
