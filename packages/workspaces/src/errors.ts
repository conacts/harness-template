import { Schema } from "effect"

import type { AccessError } from "@repo/access"

export class WorkspaceAuditRecordError extends Schema.TaggedErrorClass<WorkspaceAuditRecordError>()(
  "WorkspaceAuditRecordError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Workspace audit event recording failed.",
    })
  }
}

export class WorkspaceNotFoundError extends Schema.TaggedErrorClass<WorkspaceNotFoundError>()(
  "WorkspaceNotFoundError",
  {
    message: Schema.String,
    workspaceId: Schema.optionalKey(Schema.String),
  }
) {
  constructor(args: { readonly workspaceId?: string } = {}) {
    super({
      ...args,
      message: "Workspace not found.",
    })
  }
}

export class WorkspaceOrganizationForbiddenError extends Schema.TaggedErrorClass<WorkspaceOrganizationForbiddenError>()(
  "WorkspaceOrganizationForbiddenError",
  {
    actorOrganizationId: Schema.NullOr(Schema.String),
    message: Schema.String,
    organizationId: Schema.String,
  }
) {
  constructor(args: {
    readonly actorOrganizationId: string | null
    readonly organizationId: string
  }) {
    super({
      ...args,
      message:
        "Workspace operations require an organization-scoped actor for the requested organization.",
    })
  }
}

export class WorkspaceOrganizationRequiredError extends Schema.TaggedErrorClass<WorkspaceOrganizationRequiredError>()(
  "WorkspaceOrganizationRequiredError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "Workspace operations require an organization-scoped actor.",
    })
  }
}

export class WorkspaceSlugConflictError extends Schema.TaggedErrorClass<WorkspaceSlugConflictError>()(
  "WorkspaceSlugConflictError",
  {
    message: Schema.String,
    organizationId: Schema.String,
    slug: Schema.String,
  }
) {
  constructor(args: { readonly organizationId: string; readonly slug: string }) {
    super({
      ...args,
      message: "Workspace slug already exists in this organization.",
    })
  }
}

export class WorkspaceUpdateEmptyError extends Schema.TaggedErrorClass<WorkspaceUpdateEmptyError>()(
  "WorkspaceUpdateEmptyError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "At least one workspace field must be provided.",
    })
  }
}

export class WorkspaceRepositoryError extends Schema.TaggedErrorClass<WorkspaceRepositoryError>()(
  "WorkspaceRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Workspace repository operation failed: ${args.operation}.`,
    })
  }
}

export class WorkspaceQueuePublishError extends Schema.TaggedErrorClass<WorkspaceQueuePublishError>()(
  "WorkspaceQueuePublishError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Workspace queue event publishing failed.",
    })
  }
}

export class WorkspaceOutboxEventNotFoundError extends Schema.TaggedErrorClass<WorkspaceOutboxEventNotFoundError>()(
  "WorkspaceOutboxEventNotFoundError",
  {
    message: Schema.String,
    outboxEventId: Schema.String,
  }
) {
  constructor(args: { readonly outboxEventId: string }) {
    super({
      ...args,
      message: "Workspace outbox event not found.",
    })
  }
}

export class WorkspaceOutboxPayloadError extends Schema.TaggedErrorClass<WorkspaceOutboxPayloadError>()(
  "WorkspaceOutboxPayloadError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    outboxEventId: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly outboxEventId: string }) {
    super({
      ...args,
      message: "Workspace outbox event payload is invalid.",
    })
  }
}

export class WorkspaceOutboxRepositoryError extends Schema.TaggedErrorClass<WorkspaceOutboxRepositoryError>()(
  "WorkspaceOutboxRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Workspace outbox repository operation failed: ${args.operation}.`,
    })
  }
}

export type WorkspaceOutboxError =
  | WorkspaceOutboxEventNotFoundError
  | WorkspaceOutboxPayloadError
  | WorkspaceOutboxRepositoryError

export type WorkspaceServiceError =
  | AccessError
  | WorkspaceAuditRecordError
  | WorkspaceOutboxError
  | WorkspaceQueuePublishError
  | WorkspaceNotFoundError
  | WorkspaceOrganizationForbiddenError
  | WorkspaceOrganizationRequiredError
  | WorkspaceRepositoryError
  | WorkspaceSlugConflictError
  | WorkspaceUpdateEmptyError
