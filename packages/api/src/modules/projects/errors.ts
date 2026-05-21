import { Schema } from "effect"

export class ProjectAuditRecordError extends Schema.TaggedErrorClass<ProjectAuditRecordError>()(
  "ProjectAuditRecordError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Project audit event recording failed.",
    })
  }
}

export class ProjectNotFoundError extends Schema.TaggedErrorClass<ProjectNotFoundError>()(
  "ProjectNotFoundError",
  {
    message: Schema.String,
    projectId: Schema.optionalKey(Schema.String),
  }
) {
  constructor(args: { readonly projectId?: string } = {}) {
    super({
      ...args,
      message: "Project not found.",
    })
  }
}

export class ProjectOrganizationForbiddenError extends Schema.TaggedErrorClass<ProjectOrganizationForbiddenError>()(
  "ProjectOrganizationForbiddenError",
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
        "Project routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export class ProjectOrganizationRequiredError extends Schema.TaggedErrorClass<ProjectOrganizationRequiredError>()(
  "ProjectOrganizationRequiredError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "Project routes require an organization-scoped API key.",
    })
  }
}

export class ProjectUpdateEmptyError extends Schema.TaggedErrorClass<ProjectUpdateEmptyError>()(
  "ProjectUpdateEmptyError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "At least one project field must be provided.",
    })
  }
}

export class ProjectRepositoryError extends Schema.TaggedErrorClass<ProjectRepositoryError>()(
  "ProjectRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Project repository operation failed: ${args.operation}.`,
    })
  }
}

export class ProjectEventPublishError extends Schema.TaggedErrorClass<ProjectEventPublishError>()(
  "ProjectEventPublishError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Project event publishing failed.",
    })
  }
}

export type ProjectServiceError =
  | ProjectAuditRecordError
  | ProjectEventPublishError
  | ProjectNotFoundError
  | ProjectOrganizationForbiddenError
  | ProjectOrganizationRequiredError
  | ProjectRepositoryError
  | ProjectUpdateEmptyError
