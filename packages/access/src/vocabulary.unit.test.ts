import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { AccessDeniedError, AccessInputError } from "./errors.js"
import {
  accessDenialReasonCodes,
  accessTrustedActorTypes,
  createAccessAllowedDecision,
  createAccessDeniedDecision,
  createAccessPermissionKey,
  isAccessTrustedActorType,
  normalizeAccessActorEffect,
  normalizeAccessRequestEffect,
} from "./vocabulary.js"

describe("access vocabulary", () => {
  it.effect("normalizes authorization request vocabulary", () =>
    Effect.gen(function* () {
      const request = yield* normalizeAccessRequestEffect({
        actionId: " exports.create ",
        actor: {
          apiKeyId: " key_123 ",
          configId: " org_test ",
          environment: " test ",
          organizationId: " org_123 ",
          type: " api_key ",
          workspaceId: " workspace_123 ",
        },
        organizationId: " org_123 ",
        requiredPermissions: [
          {
            permissions: [" create ", "create", " read "],
            resource: " export_artifact ",
          },
        ],
        resource: {
          id: " export_123 ",
          organizationId: " org_123 ",
          type: " export_artifact ",
          workspaceId: " workspace_123 ",
        },
        workspaceId: " workspace_123 ",
      })

      assert.deepStrictEqual(request, {
        actionId: "exports.create",
        actor: {
          apiKeyId: "key_123",
          configId: "org_test",
          environment: "test",
          organizationId: "org_123",
          type: "api_key",
          workspaceId: "workspace_123",
        },
        organizationId: "org_123",
        requiredPermissions: [
          {
            permissions: ["create", "read"],
            resource: "export_artifact",
          },
        ],
        resource: {
          id: "export_123",
          organizationId: "org_123",
          type: "export_artifact",
          workspaceId: "workspace_123",
        },
        workspaceId: "workspace_123",
      })
      assert.strictEqual(
        createAccessPermissionKey({
          permission: request.requiredPermissions[0]?.permissions[0] ?? "",
          resource: request.requiredPermissions[0]?.resource ?? "",
        }),
        "export_artifact:create"
      )
    })
  )

  it.effect("normalizes all supported actor identities", () =>
    Effect.gen(function* () {
      const user = yield* normalizeAccessActorEffect({
        organizationId: " org_123 ",
        type: " user ",
        userId: " user_123 ",
      })
      const agent = yield* normalizeAccessActorEffect({
        agentProfileId: " agent_profile_123 ",
        agentRunId: " agent_run_123 ",
        organizationId: " org_123 ",
        type: " agent ",
      })
      const workflow = yield* normalizeAccessActorEffect({
        organizationId: " org_123 ",
        type: " workflow ",
        workflowId: " workflow_parse ",
        workflowRunId: " run_123 ",
      })
      const system = yield* normalizeAccessActorEffect({
        organizationId: " org_123 ",
        systemId: " scheduled-maintenance ",
        type: " system ",
      })

      assert.deepStrictEqual(user, {
        organizationId: "org_123",
        type: "user",
        userId: "user_123",
        workspaceId: null,
      })
      assert.deepStrictEqual(agent, {
        agentProfileId: "agent_profile_123",
        agentRunId: "agent_run_123",
        organizationId: "org_123",
        type: "agent",
        workspaceId: null,
      })
      assert.deepStrictEqual(workflow, {
        organizationId: "org_123",
        type: "workflow",
        workflowId: "workflow_parse",
        workflowRunId: "run_123",
        workspaceId: null,
      })
      assert.deepStrictEqual(system, {
        organizationId: "org_123",
        systemId: "scheduled-maintenance",
        type: "system",
        workspaceId: null,
      })
    })
  )

  it.effect("fails closed for invalid actor and permission inputs", () =>
    Effect.gen(function* () {
      const unsupportedActorError = yield* Effect.flip(
        normalizeAccessActorEffect({
          type: "connector",
        })
      )
      const missingActorIdError = yield* Effect.flip(
        normalizeAccessActorEffect({
          type: "user",
        })
      )
      const emptyPermissionError = yield* Effect.flip(
        normalizeAccessRequestEffect({
          actor: {
            apiKeyId: "key_123",
            type: "api_key",
          },
          organizationId: "org_123",
          requiredPermissions: [
            {
              permissions: [],
              resource: "export_artifact",
            },
          ],
        })
      )

      expect(unsupportedActorError).toBeInstanceOf(AccessInputError)
      assert.strictEqual(unsupportedActorError.field, "actor.type")
      expect(missingActorIdError).toBeInstanceOf(AccessInputError)
      assert.strictEqual(missingActorIdError.field, "actor.userId")
      expect(emptyPermissionError).toBeInstanceOf(AccessInputError)
      assert.strictEqual(emptyPermissionError.field, "permission.permissions")
    })
  )

  it.effect("creates stable allow and deny decisions", () =>
    Effect.gen(function* () {
      const request = yield* normalizeAccessRequestEffect({
        actionId: "exports.create",
        actor: {
          apiKeyId: "key_123",
          organizationId: "org_123",
          type: "api_key",
        },
        organizationId: "org_123",
        resource: {
          id: "export_123",
          type: "export_artifact",
        },
        workspaceId: "workspace_123",
      })
      const allowed = createAccessAllowedDecision({ request })
      const denied = createAccessDeniedDecision({
        reasonCode: "api_key_scope_denied",
        request,
        safeSummary: "API key is missing export_artifact:create.",
      })
      const error = new AccessDeniedError({ decision: denied })

      assert.ok(accessDenialReasonCodes.includes("api_key_scope_denied"))
      assert.deepStrictEqual(allowed, {
        actionId: "exports.create",
        actorType: "api_key",
        allowed: true,
        organizationId: "org_123",
        reasonCode: "allowed",
        resourceId: "export_123",
        resourceType: "export_artifact",
        safeSummary: "Access allowed.",
        workspaceId: "workspace_123",
      })
      assert.deepStrictEqual(denied, {
        actionId: "exports.create",
        actorType: "api_key",
        allowed: false,
        organizationId: "org_123",
        reasonCode: "api_key_scope_denied",
        resourceId: "export_123",
        resourceType: "export_artifact",
        safeSummary: "API key is missing export_artifact:create.",
        workspaceId: "workspace_123",
      })
      assert.strictEqual(error._tag, "AccessDeniedError")
      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(error.message, "API key is missing export_artifact:create.")
    })
  )

  it("keeps trusted actor vocabulary narrower than access actor vocabulary", () => {
    assert.deepStrictEqual(accessTrustedActorTypes, ["workflow", "system"])
    assert.strictEqual(isAccessTrustedActorType("workflow"), true)
    assert.strictEqual(isAccessTrustedActorType("system"), true)
    assert.strictEqual(isAccessTrustedActorType("user"), false)
    assert.strictEqual(isAccessTrustedActorType("api_key"), false)
    assert.strictEqual(isAccessTrustedActorType("agent"), false)
  })
})
