import type {
  ActionAuditExpectation,
  ActionId,
  ActionJourneyRequirement,
  ActionKind,
  ActionOwner,
  ActionPermissionRequirement,
  ActionSurface,
} from "./vocabulary.js"

export type ActionDefinition = {
  readonly auditExpectations: readonly ActionAuditExpectation[]
  readonly description?: string
  readonly id: ActionId
  readonly journeyRequirements: readonly ActionJourneyRequirement[]
  readonly kind: ActionKind
  readonly owner: ActionOwner
  readonly requiredPermissions: readonly ActionPermissionRequirement[]
  readonly surfaces: readonly ActionSurface[]
}

export type DefineActionInput = {
  readonly auditExpectations?: readonly ActionAuditExpectation[]
  readonly description?: string
  readonly id: ActionId
  readonly journeyRequirements?: readonly ActionJourneyRequirement[]
  readonly kind: ActionKind
  readonly owner: ActionOwner
  readonly requiredPermissions?: readonly ActionPermissionRequirement[]
  readonly surfaces: readonly ActionSurface[]
}

export function defineAction(input: DefineActionInput): ActionDefinition {
  const action = {
    auditExpectations: input.auditExpectations ?? [],
    id: input.id,
    journeyRequirements: input.journeyRequirements ?? [],
    kind: input.kind,
    owner: input.owner,
    requiredPermissions: input.requiredPermissions ?? [],
    surfaces: input.surfaces,
  }

  if (input.description === undefined) {
    return action
  }

  return {
    ...action,
    description: input.description,
  }
}
