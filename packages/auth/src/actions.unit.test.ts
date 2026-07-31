import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  authorizeEffect,
  createAccessReadersLayer,
  createActionRegistryAccessReader,
} from "@repo/access"
import {
  buildAccessMembershipRecord,
  buildAccessPermissionGrant,
  createMemoryAccessReaders,
} from "@repo/access/testing"
import { defineActionRegistry } from "@repo/actions"

import { authActionManifest } from "./actions.js"

const apiKeyActionCases = [
  { actionId: "api_keys.list", permission: "read" },
  { actionId: "api_keys.create", permission: "create" },
  { actionId: "api_keys.update", permission: "update" },
  { actionId: "api_keys.revoke", permission: "delete" },
] as const

describe("auth action manifest", () => {
  it.effect("registers self-serve organization creation with audit and browser journey proof", () =>
    Effect.gen(function* () {
      const registry = yield* defineActionRegistry({ actions: authActionManifest })
      const action = yield* registry.getActionEffect("organizations.create")

      assert.deepStrictEqual(action.requiredPermissions, [
        { permissions: ["create"], resource: "organization" },
      ])
      assert.deepStrictEqual(action.auditExpectations, [
        {
          action: "organization.created",
          outcomes: ["success"],
          proof: {
            auditRecorderPaths: ["packages/auth/src/organization/audit.ts"],
            servicePaths: ["packages/auth/src/better-auth.ts"],
            tests: [{ kind: "unit", path: "packages/auth/src/organization/audit.unit.test.ts" }],
          },
        },
      ])
      assert.deepStrictEqual(action.journeyRequirements, [
        { journeyId: "organizations.onboarding", mode: "api-live" },
      ])
    })
  )

  it.effect("authorizes canonical API key grants and denies omitted grants", () =>
    Effect.gen(function* () {
      const registry = yield* defineActionRegistry({ actions: authActionManifest })
      const actions = createActionRegistryAccessReader({ registry })

      for (const testCase of apiKeyActionCases) {
        const allowedReaders = createMemoryAccessReaders({
          memberships: [
            buildAccessMembershipRecord({
              permissions: [
                buildAccessPermissionGrant({
                  permissions: [testCase.permission],
                  resource: "apiKey",
                }),
              ],
            }),
          ],
        })
        const deniedReaders = createMemoryAccessReaders({
          memberships: [
            buildAccessMembershipRecord({
              permissions: [
                buildAccessPermissionGrant({
                  permissions: ["read"],
                  resource: "organization",
                }),
              ],
            }),
          ],
        })
        const request = {
          actionId: testCase.actionId,
          actor: { type: "user", userId: "user_123" },
          organizationId: "org_123",
        } as const

        const allowed = yield* authorizeEffect(request).pipe(
          Effect.provide(
            createAccessReadersLayer({
              ...allowedReaders.readers,
              actions,
            })
          )
        )
        const denied = yield* authorizeEffect(request).pipe(
          Effect.provide(
            createAccessReadersLayer({
              ...deniedReaders.readers,
              actions,
            })
          )
        )

        assert.strictEqual(allowed.allowed, true)
        assert.strictEqual(denied.allowed, false)
        assert.strictEqual(denied.reasonCode, "permission_missing")
        assert.strictEqual(
          denied.safeSummary,
          `Actor is missing required permission apiKey:${testCase.permission}.`
        )
      }
    })
  )
})
