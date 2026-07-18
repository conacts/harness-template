import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { SessionResolutionFailedError } from "./errors.js"
import {
  resolveApplicationSessionContextEffect,
  type ApplicationContextAuthApi,
} from "./application-context.js"
import type { SessionMembershipReader } from "./resolve.js"

const cookie = "better-auth.session_token=redacted"

const organizations = [
  {
    id: "org_123",
    logo: null,
    name: "Harness Operations",
    slug: "harness-operations",
  },
  {
    id: "org_456",
    logo: "https://example.test/logo.svg",
    name: "Review Team",
    slug: "review-team",
  },
] as const

const activeMemberships: SessionMembershipReader = {
  findMembership: async () => ({
    id: "member_123",
    organizationId: "org_123",
    role: "admin",
    userId: "user_123",
  }),
}

function createAuthApi(activeOrganizationId: string | null): ApplicationContextAuthApi {
  return {
    getSession: async () => ({
      session: {
        activeOrganizationId,
        userId: "user_123",
      },
      user: {
        email: "member@example.test",
        id: "user_123",
        image: null,
        name: "Harness Member",
      },
    }),
    listOrganizations: async () => organizations,
  }
}

describe("application session context", () => {
  it.effect("returns the signed-in user, authorized organizations, and active membership", () =>
    Effect.gen(function* () {
      const context = yield* resolveApplicationSessionContextEffect(
        { cookie },
        {
          authApi: createAuthApi("org_123"),
          memberships: activeMemberships,
        }
      )

      assert.strictEqual(context.user.email, "member@example.test")
      assert.deepStrictEqual(context.organizations, [...organizations])
      assert.deepStrictEqual(context.activeOrganization, organizations[0])
      assert.deepInclude(context.actor, {
        membership: {
          id: "member_123",
          role: "admin",
        },
        organizationId: "org_123",
        userId: "user_123",
      })
      assert.notProperty(context.user, "token")
    })
  )

  it.effect("keeps an authenticated empty or selection-required context honest", () =>
    Effect.gen(function* () {
      const context = yield* resolveApplicationSessionContextEffect(
        { cookie },
        {
          authApi: createAuthApi(null),
          memberships: activeMemberships,
        }
      )

      assert.isNull(context.actor)
      assert.isNull(context.activeOrganization)
      assert.lengthOf(context.organizations, 2)
    })
  )

  it.effect("offers authorized choices when the session's active organization is stale", () =>
    Effect.gen(function* () {
      const context = yield* resolveApplicationSessionContextEffect(
        { cookie },
        {
          authApi: createAuthApi("org_outside_memberships"),
          memberships: {
            findMembership: async () => {
              throw new Error("A stale organization must not resolve a protected actor.")
            },
          },
        }
      )

      assert.isNull(context.actor)
      assert.isNull(context.activeOrganization)
      assert.deepStrictEqual(context.organizations, [...organizations])
    })
  )

  it.effect("wraps organization-list failures without returning partial identity", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        resolveApplicationSessionContextEffect(
          { cookie },
          {
            authApi: {
              ...createAuthApi("org_123"),
              listOrganizations: async () => {
                throw new Error("database unavailable")
              },
            },
            memberships: activeMemberships,
          }
        )
      )

      assert.instanceOf(failure, SessionResolutionFailedError)
      assert.strictEqual(failure.operation, "listOrganizations")
    })
  )
})
