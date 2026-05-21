import { Data } from "effect"

export class ProjectNotFoundError extends Data.TaggedError("ProjectNotFoundError")<{
  readonly message: string
  readonly projectId?: string
}> {
  constructor(args: { readonly projectId?: string } = {}) {
    super({
      ...args,
      message: "Project not found.",
    })
  }
}

export class ProjectOrganizationForbiddenError extends Data.TaggedError(
  "ProjectOrganizationForbiddenError"
)<{
  readonly actorOrganizationId: string | null
  readonly message: string
  readonly organizationId: string
}> {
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

export class ProjectOrganizationRequiredError extends Data.TaggedError(
  "ProjectOrganizationRequiredError"
)<{
  readonly message: string
}> {
  constructor() {
    super({
      message: "Project routes require an organization-scoped API key.",
    })
  }
}

export class ProjectUpdateEmptyError extends Data.TaggedError("ProjectUpdateEmptyError")<{
  readonly message: string
}> {
  constructor() {
    super({
      message: "At least one project field must be provided.",
    })
  }
}

export class ProjectRepositoryError extends Data.TaggedError("ProjectRepositoryError")<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Project repository operation failed: ${args.operation}.`,
    })
  }
}

export class ProjectEventPublishError extends Data.TaggedError("ProjectEventPublishError")<{
  readonly cause: unknown
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Project event publishing failed.",
    })
  }
}

export type ProjectServiceError =
  | ProjectEventPublishError
  | ProjectNotFoundError
  | ProjectOrganizationForbiddenError
  | ProjectOrganizationRequiredError
  | ProjectRepositoryError
  | ProjectUpdateEmptyError
