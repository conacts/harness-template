export type ActionId = string

export type ActionOwner = string

export const actionKinds = ["query", "mutation", "workflow", "system"] as const

export type ActionKind = (typeof actionKinds)[number]

export const actionSurfaces = ["api", "cli", "sdk", "harness", "tool", "workflow", "cron"] as const

export type ActionSurface = (typeof actionSurfaces)[number]

export type ActionToolLink = {
  readonly id: string
  readonly toolName: string
}

export type ActionApiSurfaceReference = {
  readonly operationId: string
  readonly type: "api"
}

export type ActionCliSurfaceReference = {
  readonly command: string
  readonly type: "cli"
}

export type ActionSdkSurfaceReference = {
  readonly method: string
  readonly type: "sdk"
}

export type ActionHarnessSurfaceReference = {
  readonly command: string
  readonly type: "harness"
}

export type ActionToolSurfaceReference = ActionToolLink & {
  readonly type: "tool"
}

export type ActionWorkflowSurfaceReference = {
  readonly type: "workflow"
  readonly workflowId: string
}

export type ActionCronSurfaceReference = {
  readonly jobId: string
  readonly type: "cron"
}

export type ActionStructuredSurfaceReference =
  | ActionApiSurfaceReference
  | ActionCliSurfaceReference
  | ActionSdkSurfaceReference
  | ActionHarnessSurfaceReference
  | ActionToolSurfaceReference
  | ActionWorkflowSurfaceReference
  | ActionCronSurfaceReference

export type ActionSurfaceReference = ActionSurface | ActionStructuredSurfaceReference

export const actionVisibilities = ["public", "internal"] as const

export type ActionVisibility = (typeof actionVisibilities)[number]

export const actionTrustedActorTypes = ["workflow", "system"] as const

export type ActionTrustedActorType = (typeof actionTrustedActorTypes)[number]

export type ActionPermissionRequirement = {
  readonly permissions: readonly string[]
  readonly resource: string
}

export const actionAuditOutcomes = ["success", "failure", "denied", "skipped"] as const

export type ActionAuditOutcome = (typeof actionAuditOutcomes)[number]

export const actionAuditProofTestKinds = ["rollback", "unit"] as const

export type ActionAuditProofTestKind = (typeof actionAuditProofTestKinds)[number]

export type ActionAuditProofTest = {
  readonly kind: ActionAuditProofTestKind
  readonly path: string
}

export type ActionAuditProof = {
  readonly auditRecorderPaths: readonly string[]
  readonly exceptionReason?: string
  readonly servicePaths: readonly string[]
  readonly tests: readonly ActionAuditProofTest[]
}

export type ActionAuditExpectation = {
  readonly action: string
  readonly outcomes?: readonly ActionAuditOutcome[]
  readonly proof?: ActionAuditProof
  readonly resourceType?: string
}

export const actionJourneyModes = ["service", "api-in-process", "api-live", "cli", "sdk"] as const

export type ActionJourneyMode = (typeof actionJourneyModes)[number]

export type ActionJourneyRequirement = {
  readonly journeyId: string
  readonly mode?: ActionJourneyMode
}
