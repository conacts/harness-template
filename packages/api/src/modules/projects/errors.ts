import { TaggedError } from "better-result"

export class ProjectNotFoundError extends TaggedError("ProjectNotFoundError")<{
  message: string
  projectId?: string
}>() {
  constructor(args: { projectId?: string } = {}) {
    super({
      ...args,
      message: "Project not found.",
    })
  }
}

export class ProjectOrganizationForbiddenError extends TaggedError(
  "ProjectOrganizationForbiddenError"
)<{
  actorOrganizationId: string | null
  message: string
  organizationId: string
}>() {
  constructor(args: { actorOrganizationId: string | null; organizationId: string }) {
    super({
      ...args,
      message:
        "Project routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export class ProjectOrganizationRequiredError extends TaggedError(
  "ProjectOrganizationRequiredError"
)<{
  message: string
}>() {
  constructor() {
    super({
      message: "Project routes require an organization-scoped API key.",
    })
  }
}

export class ProjectUpdateEmptyError extends TaggedError("ProjectUpdateEmptyError")<{
  message: string
}>() {
  constructor() {
    super({
      message: "At least one project field must be provided.",
    })
  }
}

export class ProjectRepositoryError extends TaggedError("ProjectRepositoryError")<{
  cause: unknown
  message: string
  operation: string
}>() {
  constructor(args: { cause: unknown; operation: string }) {
    super({
      ...args,
      message: `Project repository operation failed: ${args.operation}.`,
    })
  }
}

export class ProjectEventPublishError extends TaggedError("ProjectEventPublishError")<{
  cause: unknown
  message: string
}>() {
  constructor(args: { cause: unknown }) {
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
