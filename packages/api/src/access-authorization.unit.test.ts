import type { ApiActorContext, UserActorContext } from "@repo/auth"
import { assert, describe, it } from "@effect/vitest"

import { createProductActorAccessAuthorization } from "./access-authorization.js"

describe("createProductActorAccessAuthorization", () => {
  it("maps a browser user with deterministic permission grants", () => {
    const actor = {
      actorType: "user",
      membership: {
        id: "membership_123",
        role: "admin",
      },
      organizationId: "org_123",
      permissions: {
        workspace: ["update", "read", "read"],
        organization: ["write", "read"],
      },
      userId: "user_123",
    } satisfies UserActorContext

    assert.deepStrictEqual(createProductActorAccessAuthorization(actor), {
      actor: {
        organizationId: "org_123",
        type: "user",
        userId: "user_123",
      },
      permissionGrants: [
        {
          permissions: ["read", "write"],
          resource: "organization",
        },
        {
          permissions: ["read", "update"],
          resource: "workspace",
        },
      ],
    })
  })

  it("preserves nullable API-key organization scope", () => {
    const actor = {
      actorType: "api_key",
      apiKeyId: "key_123",
      configId: "org_test",
      environment: "test",
      organizationId: null,
      permissions: {
        workspace: ["update", "read", "read"],
        organization: ["write", "read"],
      },
    } satisfies ApiActorContext

    assert.deepStrictEqual(createProductActorAccessAuthorization(actor), {
      actor: {
        apiKeyId: "key_123",
        configId: "org_test",
        environment: "test",
        organizationId: null,
        type: "api_key",
      },
      permissionGrants: [
        {
          permissions: ["read", "write"],
          resource: "organization",
        },
        {
          permissions: ["read", "update"],
          resource: "workspace",
        },
      ],
    })
  })

  it("emits only stable identity and scope fields", () => {
    const userActor = {
      actorType: "user",
      membership: {
        id: "membership_123",
        role: "member",
      },
      organizationId: "org_123",
      permissions: {},
      userId: "user_123",
    } satisfies UserActorContext
    const apiKeyActor = {
      actorType: "api_key",
      apiKeyId: "key_123",
      configId: "org_test",
      environment: "test",
      organizationId: "org_123",
      permissions: {},
    } satisfies ApiActorContext

    assert.deepStrictEqual(
      Object.keys(createProductActorAccessAuthorization(userActor).actor).sort(),
      ["organizationId", "type", "userId"]
    )
    assert.deepStrictEqual(
      Object.keys(createProductActorAccessAuthorization(apiKeyActor).actor).sort(),
      ["apiKeyId", "configId", "environment", "organizationId", "type"]
    )
  })
})
