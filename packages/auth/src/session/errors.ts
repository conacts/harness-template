import { Schema } from "effect"

export const sessionActorErrorCodes = [
  "AUTH_SESSION_UNAUTHENTICATED",
  "AUTH_SESSION_ORGANIZATION_REQUIRED",
  "AUTH_SESSION_ORGANIZATION_MISMATCH",
  "AUTH_SESSION_MEMBERSHIP_INACTIVE",
  "AUTH_SESSION_PERMISSION_DENIED",
  "AUTH_SESSION_RESOLUTION_FAILED",
] as const

export type SessionActorErrorCode = (typeof sessionActorErrorCodes)[number]

const sessionActorErrorCodeSet: ReadonlySet<string> = new Set(sessionActorErrorCodes)

export class SessionUnauthenticatedError extends Schema.TaggedErrorClass<SessionUnauthenticatedError>()(
  "SessionUnauthenticatedError",
  {
    code: Schema.Literal("AUTH_SESSION_UNAUTHENTICATED"),
    message: Schema.String,
  }
) {
  constructor() {
    super({
      code: "AUTH_SESSION_UNAUTHENTICATED",
      message: "A valid browser session is required.",
    })
  }
}

export class SessionOrganizationRequiredError extends Schema.TaggedErrorClass<SessionOrganizationRequiredError>()(
  "SessionOrganizationRequiredError",
  {
    code: Schema.Literal("AUTH_SESSION_ORGANIZATION_REQUIRED"),
    message: Schema.String,
  }
) {
  constructor() {
    super({
      code: "AUTH_SESSION_ORGANIZATION_REQUIRED",
      message: "The browser session does not have an active organization.",
    })
  }
}

export class SessionOrganizationMismatchError extends Schema.TaggedErrorClass<SessionOrganizationMismatchError>()(
  "SessionOrganizationMismatchError",
  {
    activeOrganizationId: Schema.String,
    code: Schema.Literal("AUTH_SESSION_ORGANIZATION_MISMATCH"),
    message: Schema.String,
    requestedOrganizationId: Schema.String,
  }
) {
  constructor(args: {
    readonly activeOrganizationId: string
    readonly requestedOrganizationId: string
  }) {
    super({
      ...args,
      code: "AUTH_SESSION_ORGANIZATION_MISMATCH",
      message: "The requested organization does not match the browser session.",
    })
  }
}

export class SessionMembershipInactiveError extends Schema.TaggedErrorClass<SessionMembershipInactiveError>()(
  "SessionMembershipInactiveError",
  {
    code: Schema.Literal("AUTH_SESSION_MEMBERSHIP_INACTIVE"),
    message: Schema.String,
    organizationId: Schema.String,
    userId: Schema.String,
  }
) {
  constructor(args: { readonly organizationId: string; readonly userId: string }) {
    super({
      ...args,
      code: "AUTH_SESSION_MEMBERSHIP_INACTIVE",
      message: "The browser session user is not an active member of the organization.",
    })
  }
}

export class SessionPermissionDeniedError extends Schema.TaggedErrorClass<SessionPermissionDeniedError>()(
  "SessionPermissionDeniedError",
  {
    code: Schema.Literal("AUTH_SESSION_PERMISSION_DENIED"),
    message: Schema.String,
  }
) {
  constructor() {
    super({
      code: "AUTH_SESSION_PERMISSION_DENIED",
      message: "The browser session is missing required permissions.",
    })
  }
}

export class SessionResolutionFailedError extends Schema.TaggedErrorClass<SessionResolutionFailedError>()(
  "SessionResolutionFailedError",
  {
    cause: Schema.Defect,
    code: Schema.Literal("AUTH_SESSION_RESOLUTION_FAILED"),
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      code: "AUTH_SESSION_RESOLUTION_FAILED",
      message: `Browser session resolution failed: ${args.operation}.`,
    })
  }
}

export type SessionActorError =
  | SessionMembershipInactiveError
  | SessionOrganizationMismatchError
  | SessionOrganizationRequiredError
  | SessionPermissionDeniedError
  | SessionResolutionFailedError
  | SessionUnauthenticatedError

export function isSessionActorError(error: unknown): error is SessionActorError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    sessionActorErrorCodeSet.has(error.code)
  )
}
