import { Effect } from "effect"

import type { SessionActorResolverInput, UserActorContext } from "../actor.js"
import {
  SessionMembershipInactiveError,
  SessionResolutionFailedError,
  SessionUnauthenticatedError,
} from "./errors.js"
import {
  createSessionHeaders,
  resolveSessionActorEffect,
  type SessionAuthApi,
  type SessionMembershipReader,
} from "./resolve.js"

export type ApplicationUserContext = {
  readonly email: string
  readonly id: string
  readonly image: string | null
  readonly name: string
}

export type ApplicationOrganizationContext = {
  readonly id: string
  readonly logo: string | null
  readonly name: string
  readonly slug: string
}

export type ApplicationSessionContext = {
  readonly actor: UserActorContext | null
  readonly activeOrganization: ApplicationOrganizationContext | null
  readonly organizations: ApplicationOrganizationContext[]
  readonly user: ApplicationUserContext
}

type BetterAuthApplicationSession = {
  readonly session: {
    readonly activeOrganizationId?: string | null
    readonly userId: string
  }
  readonly user: {
    readonly email: string
    readonly id: string
    readonly image?: string | null
    readonly name: string
  }
}

type BetterAuthOrganization = {
  readonly id: string
  readonly logo?: string | null
  readonly name: string
  readonly slug: string
}

export type ApplicationContextAuthApi = SessionAuthApi & {
  readonly listOrganizations: (input: {
    readonly headers: Headers
  }) => Promise<readonly BetterAuthOrganization[]>
}

export type ResolveApplicationSessionContextOptions = {
  readonly authApi: ApplicationContextAuthApi
  readonly memberships: SessionMembershipReader
}

export type ApplicationSessionContextResolver = (
  input: Pick<SessionActorResolverInput, "cookie">
) => Promise<ApplicationSessionContext>

export const resolveApplicationSessionContextEffect = Effect.fn(
  "auth.session.resolveApplicationContext"
)(function* (
  input: Pick<SessionActorResolverInput, "cookie">,
  options: ResolveApplicationSessionContextOptions
) {
  const headers = yield* createSessionHeaders(input.cookie)
  const result = yield* Effect.tryPromise({
    try: () => options.authApi.getSession({ headers }),
    catch: (cause) => new SessionResolutionFailedError({ cause, operation: "getSession" }),
  })

  if (!result) {
    return yield* Effect.fail(new SessionUnauthenticatedError())
  }

  const session = result as BetterAuthApplicationSession

  if (session.session.userId !== session.user.id) {
    return yield* Effect.fail(
      new SessionResolutionFailedError({
        cause: new Error("Better Auth session user does not match the resolved user."),
        operation: "validateSessionUser",
      })
    )
  }

  const organizations = yield* Effect.tryPromise({
    try: () => options.authApi.listOrganizations({ headers }),
    catch: (cause) => new SessionResolutionFailedError({ cause, operation: "listOrganizations" }),
  })
  const applicationOrganizations = organizations.map(toApplicationOrganization)
  const activeOrganizationId = normalizeOptionalId(session.session.activeOrganizationId)
  const activeOrganization = activeOrganizationId
    ? (applicationOrganizations.find((organization) => organization.id === activeOrganizationId) ??
      null)
    : null

  if (activeOrganizationId && !activeOrganization) {
    return yield* Effect.fail(
      new SessionMembershipInactiveError({
        organizationId: activeOrganizationId,
        userId: session.user.id,
      })
    )
  }

  const actor = activeOrganization
    ? yield* resolveSessionActorEffect(
        {
          cookie: input.cookie,
          organizationId: activeOrganization.id,
        },
        options
      )
    : null

  return {
    actor,
    activeOrganization,
    organizations: applicationOrganizations,
    user: {
      email: session.user.email,
      id: session.user.id,
      image: session.user.image ?? null,
      name: session.user.name,
    },
  } satisfies ApplicationSessionContext
})

function toApplicationOrganization(
  organization: BetterAuthOrganization
): ApplicationOrganizationContext {
  return {
    id: organization.id,
    logo: organization.logo ?? null,
    name: organization.name,
    slug: organization.slug,
  }
}

function normalizeOptionalId(value: string | null | undefined): string | null {
  const normalized = value?.trim()

  return normalized ? normalized : null
}
