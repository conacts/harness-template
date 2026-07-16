import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  SessionMembershipInactiveError,
  SessionOrganizationMismatchError,
  SessionOrganizationRequiredError,
  SessionPermissionDeniedError,
  SessionResolutionFailedError,
  SessionUnauthenticatedError,
} from "./errors.js"
import {
  resolveSessionActorEffect,
  type SessionAuthApi,
  type SessionMembershipReader,
} from "./resolve.js"

const headers = new Headers({ cookie: "better-auth.session_token=redacted" })

const validAuthApi: SessionAuthApi = {
  getSession: async () => ({
    session: {
      activeOrganizationId: "org_123",
      userId: "user_123",
    },
    user: {
      id: "user_123",
    },
  }),
}

const activeMemberships: SessionMembershipReader = {
  findMembership: async () => ({
    id: "member_123",
    organizationId: "org_123",
    role: "member",
    userId: "user_123",
  }),
}

describe("browser session actor resolution", () => {
  it.effect("normalizes a valid session without exposing session credentials", () =>
    Effect.gen(function* () {
      const actor = yield* resolveSessionActorEffect(
        {
          headers,
          organizationId: "org_123",
          permissions: {
            workspace: ["read"],
          },
        },
        {
          authApi: validAuthApi,
          memberships: activeMemberships,
        }
      )

      assert.deepStrictEqual(actor, {
        actorType: "user",
        membership: {
          id: "member_123",
          role: "member",
        },
        organizationId: "org_123",
        permissions: {
          ac: ["read"],
          apiKey: ["read"],
          invitation: [],
          member: ["read"],
          organization: ["read"],
          team: [],
          workspace: ["read"],
        },
        userId: "user_123",
      })
      assert.isFalse("token" in actor)
      assert.isFalse("sessionId" in actor)
    })
  )

  it.effect("returns typed unauthenticated and active-organization failures", () =>
    Effect.gen(function* () {
      const unauthenticated = yield* Effect.flip(
        resolveSessionActorEffect(
          { headers },
          {
            authApi: { getSession: async () => null },
            memberships: activeMemberships,
          }
        )
      )
      const organizationRequired = yield* Effect.flip(
        resolveSessionActorEffect(
          { headers },
          {
            authApi: {
              getSession: async () => ({
                session: { userId: "user_123" },
                user: { id: "user_123" },
              }),
            },
            memberships: activeMemberships,
          }
        )
      )

      assert.instanceOf(unauthenticated, SessionUnauthenticatedError)
      assert.instanceOf(organizationRequired, SessionOrganizationRequiredError)
    })
  )

  it.effect(
    "denies a target organization outside the active session before membership lookup",
    () =>
      Effect.gen(function* () {
        let membershipReads = 0
        const failure = yield* Effect.flip(
          resolveSessionActorEffect(
            {
              headers,
              organizationId: "org_other",
            },
            {
              authApi: validAuthApi,
              memberships: {
                findMembership: async () => {
                  membershipReads += 1
                  return null
                },
              },
            }
          )
        )

        assert.instanceOf(failure, SessionOrganizationMismatchError)
        assert.strictEqual(membershipReads, 0)
      })
  )

  it.effect("returns typed inactive-membership and insufficient-permission failures", () =>
    Effect.gen(function* () {
      const inactiveMembership = yield* Effect.flip(
        resolveSessionActorEffect(
          { headers },
          {
            authApi: validAuthApi,
            memberships: { findMembership: async () => null },
          }
        )
      )
      const permissionDenied = yield* Effect.flip(
        resolveSessionActorEffect(
          {
            headers,
            permissions: {
              workspace: ["create"],
            },
          },
          {
            authApi: validAuthApi,
            memberships: activeMemberships,
          }
        )
      )

      assert.instanceOf(inactiveMembership, SessionMembershipInactiveError)
      assert.instanceOf(permissionDenied, SessionPermissionDeniedError)
    })
  )

  it.effect("wraps Better Auth and membership reader failures", () =>
    Effect.gen(function* () {
      const authFailure = yield* Effect.flip(
        resolveSessionActorEffect(
          { headers },
          {
            authApi: {
              getSession: async () => {
                throw new Error("database unavailable")
              },
            },
            memberships: activeMemberships,
          }
        )
      )
      const membershipFailure = yield* Effect.flip(
        resolveSessionActorEffect(
          { headers },
          {
            authApi: validAuthApi,
            memberships: {
              findMembership: async () => {
                throw new Error("database unavailable")
              },
            },
          }
        )
      )

      assert.instanceOf(authFailure, SessionResolutionFailedError)
      assert.strictEqual(authFailure.operation, "getSession")
      assert.instanceOf(membershipFailure, SessionResolutionFailedError)
      assert.strictEqual(membershipFailure.operation, "findMembership")
    })
  )
})
