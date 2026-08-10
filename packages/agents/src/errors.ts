import { Schema } from "effect"

import type { AccessError } from "@repo/access"

export class AgentsRepositoryError extends Schema.TaggedErrorClass<AgentsRepositoryError>()(
  "AgentsRepositoryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Agents repository operation failed: ${args.operation}.`,
    })
  }
}

export class AgentsInputError extends Schema.TaggedErrorClass<AgentsInputError>()(
  "AgentsInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {}

export class AgentsInvalidCursorError extends Schema.TaggedErrorClass<AgentsInvalidCursorError>()(
  "AgentsInvalidCursorError",
  {
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly reason: string }) {
    super({
      message: "The agent run cursor is invalid for this collection query.",
      reason: args.reason,
    })
  }
}

export class AgentsConfigurationError extends Schema.TaggedErrorClass<AgentsConfigurationError>()(
  "AgentsConfigurationError",
  {
    message: Schema.String,
    setting: Schema.String,
  }
) {
  constructor(args: { readonly setting: string }) {
    super({
      message: "The Agents service is missing required runtime configuration.",
      setting: args.setting,
    })
  }
}

export class AgentsNotFoundError extends Schema.TaggedErrorClass<AgentsNotFoundError>()(
  "AgentsNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceId: string; readonly resourceType: string }) {
    super({
      ...args,
      message: `Agent ${args.resourceType} was not found: ${args.resourceId}.`,
    })
  }
}

export class AgentsScopeMismatchError extends Schema.TaggedErrorClass<AgentsScopeMismatchError>()(
  "AgentsScopeMismatchError",
  {
    actualOrganizationId: Schema.NullOr(Schema.String),
    actualWorkspaceId: Schema.NullOr(Schema.String),
    expectedOrganizationId: Schema.String,
    expectedWorkspaceId: Schema.NullOr(Schema.String),
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: {
    readonly actualOrganizationId?: string | null
    readonly actualWorkspaceId?: string | null
    readonly expectedOrganizationId: string
    readonly expectedWorkspaceId?: string | null
    readonly resourceId: string
    readonly resourceType: string
  }) {
    super({
      actualOrganizationId: args.actualOrganizationId ?? null,
      actualWorkspaceId: args.actualWorkspaceId ?? null,
      expectedOrganizationId: args.expectedOrganizationId,
      expectedWorkspaceId: args.expectedWorkspaceId ?? null,
      message: `Agent ${args.resourceType} is outside the requested organization or workspace scope.`,
      resourceId: args.resourceId,
      resourceType: args.resourceType,
    })
  }
}

export class AgentsLinkMismatchError extends Schema.TaggedErrorClass<AgentsLinkMismatchError>()(
  "AgentsLinkMismatchError",
  {
    leftResourceId: Schema.String,
    leftResourceType: Schema.String,
    message: Schema.String,
    rightResourceId: Schema.String,
    rightResourceType: Schema.String,
  }
) {
  constructor(args: {
    readonly leftResourceId: string
    readonly leftResourceType: string
    readonly rightResourceId: string
    readonly rightResourceType: string
  }) {
    super({
      ...args,
      message: `Agent ${args.leftResourceType} ${args.leftResourceId} does not belong to ${args.rightResourceType} ${args.rightResourceId}.`,
    })
  }
}

export class AgentsArtifactLinkNotFoundError extends Schema.TaggedErrorClass<AgentsArtifactLinkNotFoundError>()(
  "AgentsArtifactLinkNotFoundError",
  {
    message: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceType: string }) {
    super({
      ...args,
      message: "Agent artifact linked resource was not found or is unavailable.",
    })
  }
}

export class AgentsArtifactLinkValidationError extends Schema.TaggedErrorClass<AgentsArtifactLinkValidationError>()(
  "AgentsArtifactLinkValidationError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly resourceType: string
  }) {
    super({
      ...args,
      message: "Agent artifact linked resource validation failed.",
    })
  }
}

export class AgentsStateError extends Schema.TaggedErrorClass<AgentsStateError>()(
  "AgentsStateError",
  {
    action: Schema.String,
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
    status: Schema.String,
  }
) {
  constructor(args: {
    readonly action: string
    readonly resourceId: string
    readonly resourceType: string
    readonly status: string
  }) {
    super({
      ...args,
      message: `Cannot ${args.action} ${args.resourceType} ${args.resourceId} while status is ${args.status}.`,
    })
  }
}

export class AgentsAuditRecordError extends Schema.TaggedErrorClass<AgentsAuditRecordError>()(
  "AgentsAuditRecordError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      cause: args.cause,
      message: "Agent audit recording failed.",
    })
  }
}

export class AgentsToolRegistryError extends Schema.TaggedErrorClass<AgentsToolRegistryError>()(
  "AgentsToolRegistryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
    toolId: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly toolId: string
  }) {
    super({
      ...args,
      message: `Agent tool registry operation failed: ${args.operation}.`,
    })
  }
}

export class AgentsToolPermissionError extends Schema.TaggedErrorClass<AgentsToolPermissionError>()(
  "AgentsToolPermissionError",
  {
    message: Schema.String,
    missingPermissions: Schema.Array(Schema.String),
    toolId: Schema.String,
  }
) {
  constructor(args: { readonly missingPermissions: readonly string[]; readonly toolId: string }) {
    super({
      ...args,
      message: `Agent run is missing permissions required by tool ${args.toolId}.`,
    })
  }
}

export class AgentsToolApprovalRequiredError extends Schema.TaggedErrorClass<AgentsToolApprovalRequiredError>()(
  "AgentsToolApprovalRequiredError",
  {
    message: Schema.String,
    status: Schema.String,
    toolId: Schema.String,
  }
) {
  constructor(args: { readonly status: string; readonly toolId: string }) {
    super({
      ...args,
      message: `Tool ${args.toolId} requires approval before it can reach status ${args.status}.`,
    })
  }
}

export class AgentsToolExecutionError extends Schema.TaggedErrorClass<AgentsToolExecutionError>()(
  "AgentsToolExecutionError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    toolCallId: Schema.String,
    toolId: Schema.String,
    toolInvocationId: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly toolCallId: string
    readonly toolId: string
    readonly toolInvocationId: string
  }) {
    super({
      ...args,
      message: `Agent tool execution failed: ${args.toolId}.`,
    })
  }
}

export class AgentsToolExecutionLedgerError extends Schema.TaggedErrorClass<AgentsToolExecutionLedgerError>()(
  "AgentsToolExecutionLedgerError",
  {
    cause: Schema.Unknown,
    executionCause: Schema.NullOr(Schema.Unknown),
    message: Schema.String,
    stage: Schema.Literals(["pending", "running", "completed", "failed"]),
    toolCallId: Schema.String,
    toolId: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly executionCause?: unknown
    readonly stage: "pending" | "running" | "completed" | "failed"
    readonly toolCallId: string
    readonly toolId: string
  }) {
    super({
      cause: args.cause,
      executionCause: args.executionCause ?? null,
      message: `Agent tool invocation ledger update failed during ${args.stage}.`,
      stage: args.stage,
      toolCallId: args.toolCallId,
      toolId: args.toolId,
    })
  }
}

export type AgentsToolExecutionKernelError =
  | AgentsServiceError
  | AgentsToolExecutionError
  | AgentsToolExecutionLedgerError

export class AgentsSdkAdapterError extends Schema.TaggedErrorClass<AgentsSdkAdapterError>()(
  "AgentsSdkAdapterError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Agent AI SDK adapter operation failed: ${args.operation}.`,
    })
  }
}

export type AgentsSdkError = AgentsSdkAdapterError

export type AgentsServiceError =
  | AccessError
  | AgentsArtifactLinkNotFoundError
  | AgentsArtifactLinkValidationError
  | AgentsAuditRecordError
  | AgentsConfigurationError
  | AgentsInputError
  | AgentsInvalidCursorError
  | AgentsLinkMismatchError
  | AgentsNotFoundError
  | AgentsRepositoryError
  | AgentsScopeMismatchError
  | AgentsStateError
  | AgentsToolApprovalRequiredError
  | AgentsToolPermissionError
  | AgentsToolRegistryError
