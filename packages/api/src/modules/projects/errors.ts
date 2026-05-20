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

export type ProjectServiceError =
  | ProjectNotFoundError
  | ProjectOrganizationForbiddenError
  | ProjectOrganizationRequiredError
  | ProjectUpdateEmptyError
