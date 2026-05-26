import type {
  ActionAuditExpectation,
  ActionId,
  ActionJourneyRequirement,
  ActionKind,
  ActionOwner,
  ActionPermissionRequirement,
  ActionSurfaceReference,
  ActionToolLink,
  ActionTrustedActorType,
  ActionVisibility,
} from "./vocabulary.js"

export type ActionDefinition = {
  readonly auditOptOutReason?: string
  readonly auditExpectations: readonly ActionAuditExpectation[]
  readonly description?: string
  readonly id: ActionId
  readonly journeyRequirements: readonly ActionJourneyRequirement[]
  readonly kind: ActionKind
  readonly owner: ActionOwner
  readonly requiredPermissions: readonly ActionPermissionRequirement[]
  readonly surfaces: readonly ActionSurfaceReference[]
  readonly tool?: ActionToolLink
  readonly trustedActorTypes: readonly ActionTrustedActorType[]
  readonly visibility: ActionVisibility
}

export type DefineActionInput = {
  readonly auditOptOutReason?: string
  readonly auditExpectations?: readonly ActionAuditExpectation[]
  readonly description?: string
  readonly id: ActionId
  readonly journeyRequirements?: readonly ActionJourneyRequirement[]
  readonly kind: ActionKind
  readonly owner: ActionOwner
  readonly requiredPermissions?: readonly ActionPermissionRequirement[]
  readonly surfaces?: readonly ActionSurfaceReference[]
  readonly tool?: ActionToolLink
  readonly trustedActorTypes?: readonly ActionTrustedActorType[]
  readonly visibility?: ActionVisibility
}

export function defineAction(input: DefineActionInput): ActionDefinition {
  const action = {
    auditExpectations: input.auditExpectations ?? [],
    id: input.id,
    journeyRequirements: input.journeyRequirements ?? [],
    kind: input.kind,
    owner: input.owner,
    requiredPermissions: input.requiredPermissions ?? [],
    surfaces: input.surfaces ?? [],
    trustedActorTypes: input.trustedActorTypes ?? [],
    visibility: input.visibility ?? "public",
  }

  return {
    ...action,
    ...(input.auditOptOutReason === undefined
      ? {}
      : {
          auditOptOutReason: input.auditOptOutReason,
        }),
    ...(input.description === undefined
      ? {}
      : {
          description: input.description,
        }),
    ...(input.tool === undefined
      ? {}
      : {
          tool: input.tool,
        }),
  }
}
