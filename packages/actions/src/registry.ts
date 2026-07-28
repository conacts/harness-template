import { Effect } from "effect"

import { ActionDefinitionError, ActionNotFoundError } from "./errors.js"
import type { ActionDefinition } from "./action.js"
import {
  actionAuditOutcomes,
  actionAuditProofTestKinds,
  actionJourneyModes,
  actionKinds,
  actionSurfaces,
  actionTrustedActorTypes,
  actionVisibilities,
  type ActionSurface,
  type ActionSurfaceReference,
  type ActionToolLink,
  type ActionToolSurfaceReference,
  type ActionTrustedActorType,
} from "./vocabulary.js"

export const actionIdPattern =
  /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*)+$/

export const actionOwnerPattern = /^(@repo|apps)\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

const actionAuditEventPattern = actionIdPattern

const actionAuditProofPathPattern = /^(apps|packages)\/[A-Za-z0-9._/-]+$/

const actionJourneyIdPattern = /^[a-z][a-z0-9]*(?:[-_.][a-z0-9]+)*$/

const actionMetadataSegmentPattern = /^[a-z][a-z0-9]*(?:[-_:][a-z0-9]+)*$/

const actionPermissionResourcePattern = /^[a-z][A-Za-z0-9]*(?:[-_:][a-z][A-Za-z0-9]*)*$/

const actionToolNamePattern = /^[A-Za-z_$][A-Za-z0-9_$]*$/

const actionOperationIdPattern = /^[A-Za-z][A-Za-z0-9_]*$/

const actionSdkMethodPattern = /^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$/

const actionAuditOutcomeSet = new Set<string>(actionAuditOutcomes)

const actionAuditProofTestKindSet = new Set<string>(actionAuditProofTestKinds)

const actionJourneyModeSet = new Set<string>(actionJourneyModes)

const actionKindSet = new Set<string>(actionKinds)

const actionSurfaceSet = new Set<string>(actionSurfaces)

const actionTrustedActorTypeSet = new Set<string>(actionTrustedActorTypes)

const actionVisibilitySet = new Set<string>(actionVisibilities)

export type ActionRegistry = {
  readonly getActionEffect: (
    actionId: string
  ) => Effect.Effect<ActionDefinition, ActionNotFoundError>
  readonly listActionsEffect: () => Effect.Effect<readonly ActionDefinition[]>
}

export type DefineActionRegistryInput = {
  readonly actions: readonly ActionDefinitionCandidate[]
}

export const defineActionRegistry = Effect.fn("actions.registry.define")(function* (
  input: DefineActionRegistryInput
) {
  yield* validateActionsEffect(input.actions)

  const actions = input.actions.map(normalizeValidatedAction)
  const actionsById = new Map(actions.map((action) => [action.id, action]))

  const getActionEffect = Effect.fn("actions.registry.getAction")(function* (actionId: string) {
    const action = actionsById.get(actionId)

    if (!action) {
      return yield* Effect.fail(new ActionNotFoundError({ actionId }))
    }

    return action
  })

  const listActionsEffect = Effect.fn("actions.registry.listActions")(() => Effect.succeed(actions))

  return {
    getActionEffect,
    listActionsEffect,
  } satisfies ActionRegistry
})

export type ActionDefinitionCandidate = Omit<ActionDefinition, "trustedActorTypes"> & {
  readonly trustedActorTypes: readonly string[]
}

const validateActionsEffect = Effect.fn("actions.registry.validateActions")(function* (
  actions: readonly ActionDefinitionCandidate[]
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
  action: ActionDefinitionCandidate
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

  const normalizedSurfaceTypes: string[] = []

  for (const surface of action.surfaces) {
    normalizedSurfaceTypes.push(yield* validateActionSurfaceEffect(action.id, surface))
  }

  yield* validateUniqueValuesEffect({
    actionId: action.id,
    label: "Action surfaces",
    values: normalizedSurfaceTypes,
  })

  yield* validateToolLinkEffect(action)
  yield* validateTrustedActorTypesEffect(action)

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
  action: ActionDefinitionCandidate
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
  action: ActionDefinitionCandidate
) {
  const toolSurface = getStructuredToolSurface(action.surfaces)
  const hasToolSurface = action.surfaces.some((surface) => getActionSurfaceType(surface) === "tool")

  if (hasToolSurface && action.tool === undefined && toolSurface === undefined) {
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

  if (
    toolSurface !== undefined &&
    action.tool !== undefined &&
    !isSameToolLink(toolSurface, action.tool)
  ) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: "Structured tool surface metadata must match the action tool reference.",
      })
    )
  }

  const tool = action.tool ?? toolSurface

  if (tool === undefined) {
    return
  }

  if (!actionIdPattern.test(tool.id)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: `Tool id ${tool.id} is invalid.`,
      })
    )
  }

  if (!actionToolNamePattern.test(tool.toolName)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: action.id,
        reason: `Tool name ${tool.toolName} is invalid.`,
      })
    )
  }
})

const validateTrustedActorTypesEffect = Effect.fn("actions.registry.validateTrustedActorTypes")(
  function* (action: ActionDefinitionCandidate) {
    yield* validateUniqueValuesEffect({
      actionId: action.id,
      label: "Trusted actor types",
      values: action.trustedActorTypes,
    })

    for (const actorType of action.trustedActorTypes) {
      if (!actionTrustedActorTypeSet.has(actorType)) {
        return yield* Effect.fail(
          new ActionDefinitionError({
            actionId: action.id,
            reason: `Trusted actor type ${actorType} is invalid.`,
          })
        )
      }
    }
  }
)

function normalizeValidatedAction(action: ActionDefinitionCandidate): ActionDefinition {
  return {
    ...action,
    trustedActorTypes: action.trustedActorTypes.filter(isActionTrustedActorType),
  }
}

function isActionTrustedActorType(value: string): value is ActionTrustedActorType {
  return actionTrustedActorTypeSet.has(value)
}

const validateActionSurfaceEffect = Effect.fn("actions.registry.validateActionSurface")(function* (
  actionId: string,
  surface: ActionSurfaceReference
) {
  const surfaceType = getActionSurfaceType(surface)

  if (!actionSurfaceSet.has(surfaceType)) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId,
        reason: `Action surface ${surfaceType} is invalid.`,
      })
    )
  }

  if (typeof surface === "string") {
    return surface
  }

  yield* validateStructuredActionSurfaceEffect(actionId, surface)

  return surfaceType
})

const validateStructuredActionSurfaceEffect = Effect.fn(
  "actions.registry.validateStructuredActionSurface"
)(function* (actionId: string, surface: Exclude<ActionSurfaceReference, ActionSurface>) {
  switch (surface.type) {
    case "api":
      return yield* validatePatternSurfaceValueEffect({
        actionId,
        label: "API operation id",
        pattern: actionOperationIdPattern,
        value: surface.operationId,
      })

    case "cli":
      return yield* validateNonEmptySurfaceValueEffect({
        actionId,
        label: "CLI command",
        value: surface.command,
      })

    case "sdk":
      return yield* validatePatternSurfaceValueEffect({
        actionId,
        label: "SDK method",
        pattern: actionSdkMethodPattern,
        value: surface.method,
      })

    case "harness":
      return yield* validateNonEmptySurfaceValueEffect({
        actionId,
        label: "Harness command",
        value: surface.command,
      })

    case "tool":
      return yield* validateToolReferenceEffect(actionId, surface)

    case "workflow":
      return yield* validatePatternSurfaceValueEffect({
        actionId,
        label: "Workflow id",
        pattern: actionJourneyIdPattern,
        value: surface.workflowId,
      })

    case "cron":
      return yield* validatePatternSurfaceValueEffect({
        actionId,
        label: "Cron job id",
        pattern: actionJourneyIdPattern,
        value: surface.jobId,
      })
  }

  return assertUnhandledStructuredSurface(surface)
})

const validateNonEmptySurfaceValueEffect = Effect.fn(
  "actions.registry.validateNonEmptySurfaceValue"
)(function* (input: {
  readonly actionId: string
  readonly label: string
  readonly value: unknown
}) {
  if (typeof input.value !== "string" || input.value.trim().length === 0) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId: input.actionId,
        reason: `${input.label} must be a non-empty string.`,
      })
    )
  }
})

const validatePatternSurfaceValueEffect = Effect.fn("actions.registry.validatePatternSurfaceValue")(
  function* (input: {
    readonly actionId: string
    readonly label: string
    readonly pattern: RegExp
    readonly value: unknown
  }) {
    if (typeof input.value !== "string" || !input.pattern.test(input.value)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId: input.actionId,
          reason: `${input.label} ${String(input.value)} is invalid.`,
        })
      )
    }
  }
)

const validateToolReferenceEffect = Effect.fn("actions.registry.validateToolReference")(function* (
  actionId: string,
  tool: ActionToolLink
) {
  yield* validatePatternSurfaceValueEffect({
    actionId,
    label: "Tool id",
    pattern: actionIdPattern,
    value: tool.id,
  })
  yield* validatePatternSurfaceValueEffect({
    actionId,
    label: "Tool name",
    pattern: actionToolNamePattern,
    value: tool.toolName,
  })
})

function getActionSurfaceType(surface: unknown): string {
  if (typeof surface === "string") {
    return surface
  }

  if (hasStringTypeProperty(surface)) {
    return surface.type
  }

  return String(surface)
}

function hasStringTypeProperty(value: unknown): value is { readonly type: string } {
  return (
    typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
  )
}

function getStructuredToolSurface(
  surfaces: readonly ActionSurfaceReference[]
): ActionToolSurfaceReference | undefined {
  return surfaces.find(isStructuredToolSurface)
}

function isStructuredToolSurface(
  surface: ActionSurfaceReference
): surface is ActionToolSurfaceReference {
  return typeof surface !== "string" && surface.type === "tool"
}

function isSameToolLink(first: ActionToolLink, second: ActionToolLink): boolean {
  return first.id === second.id && first.toolName === second.toolName
}

function assertUnhandledStructuredSurface(surface: never): never {
  return surface
}

const validatePermissionRequirementEffect = Effect.fn(
  "actions.registry.validatePermissionRequirement"
)(function* (actionId: string, requirement: ActionDefinition["requiredPermissions"][number]) {
  if (!actionPermissionResourcePattern.test(requirement.resource)) {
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

    if (expectation.proof !== undefined) {
      yield* validateAuditProofEffect(actionId, expectation)
    }
  }
)

const validateAuditProofEffect = Effect.fn("actions.registry.validateAuditProof")(function* (
  actionId: string,
  expectation: ActionDefinition["auditExpectations"][number]
) {
  const proof = expectation.proof

  if (proof === undefined) {
    return
  }

  if (proof.auditRecorderPaths.length === 0 || proof.servicePaths.length === 0) {
    return yield* Effect.fail(
      new ActionDefinitionError({
        actionId,
        reason: `Audit proof for ${expectation.action} must declare at least one service path and one audit recorder path.`,
      })
    )
  }

  yield* validateUniqueValuesEffect({
    actionId,
    label: `Audit recorder paths for ${expectation.action}`,
    values: proof.auditRecorderPaths,
  })
  yield* validateUniqueValuesEffect({
    actionId,
    label: `Audit service paths for ${expectation.action}`,
    values: proof.servicePaths,
  })
  yield* validateUniqueValuesEffect({
    actionId,
    label: `Audit test paths for ${expectation.action}`,
    values: proof.tests.map((test) => test.path),
  })

  for (const filePath of [
    ...proof.auditRecorderPaths,
    ...proof.servicePaths,
    ...proof.tests.map((test) => test.path),
  ]) {
    if (!isValidAuditProofPath(filePath)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit proof path ${filePath} for ${expectation.action} must be a normalized repository-relative app or package path.`,
        })
      )
    }
  }

  if (proof.exceptionReason !== undefined) {
    if (proof.exceptionReason.trim().length === 0) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit proof exception for ${expectation.action} must have a non-empty reason.`,
        })
      )
    }

    if (proof.tests.length > 0) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit proof for ${expectation.action} cannot declare both test evidence and an exception.`,
        })
      )
    }

    return
  }

  for (const test of proof.tests) {
    if (!actionAuditProofTestKindSet.has(test.kind)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit proof test kind ${test.kind} for ${expectation.action} is invalid.`,
        })
      )
    }

    const expectedSegment = test.kind === "rollback" ? ".int.test." : ".unit.test."
    const expectedLabel = test.kind === "rollback" ? "integration test" : "unit test"

    if (!test.path.includes(expectedSegment)) {
      return yield* Effect.fail(
        new ActionDefinitionError({
          actionId,
          reason: `Audit ${test.kind} proof for ${expectation.action} must reference a ${expectedLabel} file.`,
        })
      )
    }
  }
})

function isValidAuditProofPath(filePath: string): boolean {
  return (
    actionAuditProofPathPattern.test(filePath) &&
    !filePath.includes("..") &&
    !filePath.includes("//") &&
    !filePath.endsWith("/")
  )
}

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
