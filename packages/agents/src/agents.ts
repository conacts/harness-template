import { Schema } from "effect"

import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"

export const agentProfileIdPrefix = "agent_profile_"
export const agentRunIdPrefix = "agent_run_"
export const agentPermissionSnapshotIdPrefix = "agent_perm_"
export const agentRunStepIdPrefix = "agent_step_"
export const agentToolInvocationIdPrefix = "agent_tool_"
export const agentApprovalRequestIdPrefix = "agent_approval_"
export const agentArtifactIdPrefix = "agent_artifact_"

export const agentProfileResourceType = "agent_profile"
export const agentRunResourceType = "agent_run"
export const agentPermissionSnapshotResourceType = "agent_permission_snapshot"
export const agentRunStepResourceType = "agent_run_step"
export const agentToolInvocationResourceType = "agent_tool_invocation"
export const agentApprovalRequestResourceType = "agent_approval_request"
export const agentArtifactResourceType = "agent_artifact"
export const chatResourceType = "chat"
export const chatMessageResourceType = "chat_message"
export const chatStreamResourceType = "chat_stream"

export const agentProfileStatuses = ["active", "archived"] as const
export const agentRunStatuses = [
  "pending",
  "running",
  "waiting_for_approval",
  "completed",
  "failed",
  "canceled",
] as const
export const agentRunOrigins = ["chat", "workflow", "cron", "api", "system"] as const
export const agentActorTypes = ["user", "api_key", "agent", "system", "workflow"] as const
export const agentRunStepKinds = [
  "model_call",
  "tool_call",
  "tool_result",
  "approval",
  "artifact",
  "message",
  "system",
] as const
export const agentRunStepStatuses = [
  "pending",
  "running",
  "completed",
  "failed",
  "skipped",
] as const
export const agentToolInvocationStatuses = [
  "pending",
  "waiting_for_approval",
  "running",
  "completed",
  "failed",
  "denied",
  "canceled",
] as const
export const agentApprovalRequestStatuses = [
  "pending",
  "approved",
  "denied",
  "expired",
  "canceled",
] as const

export type AgentProfileStatus = (typeof agentProfileStatuses)[number]
export type AgentRunStatus = (typeof agentRunStatuses)[number]
export type AgentRunOrigin = (typeof agentRunOrigins)[number]
export type AgentActorType = (typeof agentActorTypes)[number]
export type AgentRunStepKind = (typeof agentRunStepKinds)[number]
export type AgentRunStepStatus = (typeof agentRunStepStatuses)[number]
export type AgentToolInvocationStatus = (typeof agentToolInvocationStatuses)[number]
export type AgentApprovalRequestStatus = (typeof agentApprovalRequestStatuses)[number]

export type AgentJsonPrimitive = boolean | number | string | null
export type AgentJsonValue = AgentJsonPrimitive | readonly AgentJsonValue[] | AgentJsonObject
export type AgentJsonObject = {
  readonly [key: string]: AgentJsonValue
}

export type AgentActor = {
  readonly id?: string | null
  readonly type: AgentActorType
}

export type AgentAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type AgentOrganizationContext = {
  readonly actor: AgentActor
  readonly authorization: AgentAccessAuthorizationInput
  readonly correlationId?: string | null
  readonly organizationId: string
  readonly requestId?: string | null
  readonly workspaceId?: string | null
}

const nonEmptyAgentStringSchema = Schema.String.check(Schema.isNonEmpty())
const nullableAgentStringSchema = Schema.NullOr(nonEmptyAgentStringSchema)

export const agentActorTypeSchema = Schema.Literals(agentActorTypes)
export const agentActorSchema = Schema.Struct({
  id: Schema.optionalKey(nullableAgentStringSchema),
  type: agentActorTypeSchema,
})
export const agentOrganizationContextSchema = Schema.Struct({
  actor: agentActorSchema,
  correlationId: Schema.optionalKey(nullableAgentStringSchema),
  organizationId: nonEmptyAgentStringSchema,
  requestId: Schema.optionalKey(nullableAgentStringSchema),
  workspaceId: Schema.optionalKey(nullableAgentStringSchema),
})

export function createAgentProfileId(): string {
  return `${agentProfileIdPrefix}${crypto.randomUUID()}`
}

export function createAgentRunId(): string {
  return `${agentRunIdPrefix}${crypto.randomUUID()}`
}

export function createAgentPermissionSnapshotId(): string {
  return `${agentPermissionSnapshotIdPrefix}${crypto.randomUUID()}`
}

export function createAgentRunStepId(): string {
  return `${agentRunStepIdPrefix}${crypto.randomUUID()}`
}

export function createAgentToolInvocationId(): string {
  return `${agentToolInvocationIdPrefix}${crypto.randomUUID()}`
}

export function createAgentApprovalRequestId(): string {
  return `${agentApprovalRequestIdPrefix}${crypto.randomUUID()}`
}

export function createAgentArtifactId(): string {
  return `${agentArtifactIdPrefix}${crypto.randomUUID()}`
}
