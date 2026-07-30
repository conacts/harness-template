import { Effect } from "effect"

import {
  hasProductPermission,
  type SessionActorResolverInput,
  type UserActorContext,
} from "../actor.js"
import { resolveOrganizationRolePermissions } from "../organization/access-control.js"
import {
  SessionMembershipInactiveError,
  SessionOrganizationMismatchError,
  SessionOrganizationRequiredError,
  SessionPermissionDeniedError,
  SessionResolutionFailedError,
  SessionUnauthenticatedError,
} from "./errors.js"

type BetterAuthSessionResult = {
  readonly session: {
    readonly activeOrganizationId?: string | null
    readonly userId: string
  }
  readonly user: {
    readonly id: string
  }
}

export type SessionAuthApi = {
  readonly getSession: (input: {
    readonly headers: Headers
  }) => Promise<BetterAuthSessionResult | null>
}

type SessionMembershipRecord = {
  readonly id: string
  readonly organizationId: string
  readonly role: string
  readonly userId: string
}

export type SessionMembershipReader = {
  readonly findMembership: (input: {
    readonly organizationId: string
    readonly userId: string
  }) => Promise<SessionMembershipRecord | null>
}

export type ResolveSessionActorEffectOptions = {
  readonly authApi: SessionAuthApi
  readonly memberships: SessionMembershipReader
}

export const resolveSessionActorEffect = Effect.fn("auth.session.resolveActor")(function* (
  input: SessionActorResolverInput,
  options: ResolveSessionActorEffectOptions
) {
  const headers = yield* createSessionHeaders(input.cookie)
  const result = yield* Effect.tryPromise({
    try: () => options.authApi.getSession({ headers }),
    catch: (cause) => new SessionResolutionFailedError({ cause, operation: "getSession" }),
  })

  if (!result) {
    return yield* Effect.fail(new SessionUnauthenticatedError())
  }

  if (result.session.userId !== result.user.id) {
    return yield* Effect.fail(
      new SessionResolutionFailedError({
        cause: new Error("Better Auth session user does not match the resolved user."),
        operation: "validateSessionUser",
      })
    )
  }

  const organizationId = normalizeOptionalId(result.session.activeOrganizationId)

  if (organizationId === null || organizationId.length === 0) {
    return yield* Effect.fail(new SessionOrganizationRequiredError())
  }

  if (
    input.organizationId !== undefined &&
    input.organizationId.length > 0 &&
    input.organizationId !== organizationId
  ) {
    return yield* Effect.fail(
      new SessionOrganizationMismatchError({
        activeOrganizationId: organizationId,
        requestedOrganizationId: input.organizationId,
      })
    )
  }

  const membership = yield* Effect.tryPromise({
    try: () =>
      options.memberships.findMembership({
        organizationId,
        userId: result.user.id,
      }),
    catch: (cause) => new SessionResolutionFailedError({ cause, operation: "findMembership" }),
  })

  if (
    !membership ||
    membership.organizationId !== organizationId ||
    membership.userId !== result.user.id
  ) {
    return yield* Effect.fail(
      new SessionMembershipInactiveError({
        organizationId,
        userId: result.user.id,
      })
    )
  }

  const actor = {
    actorType: "user",
    membership: {
      id: membership.id,
      role: membership.role,
    },
    organizationId,
    permissions: resolveOrganizationRolePermissions(membership.role),
    userId: result.user.id,
  } satisfies UserActorContext

  if (input.permissions && !hasProductPermission(actor, input.permissions)) {
    return yield* Effect.fail(new SessionPermissionDeniedError())
  }

  return actor
})

const maximumBrowserSessionCookieLength = 16_384

export function createSessionHeaders(
  cookie: string | null
): Effect.Effect<Headers, SessionUnauthenticatedError> {
  if (cookie === null || cookie.length === 0) {
    return Effect.succeed(new Headers())
  }

  if (new TextEncoder().encode(cookie).byteLength > maximumBrowserSessionCookieLength) {
    return Effect.fail(new SessionUnauthenticatedError())
  }

  return Effect.try({
    try: () => new Headers({ cookie }),
    catch: () => new SessionUnauthenticatedError(),
  })
}

function normalizeOptionalId(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? ""

  return normalized.length > 0 ? normalized : null
}
