import type { ApiActorContext } from "@repo/auth"
import { assert, describe, it } from "@effect/vitest"

import { createApiKeyAccessAuthorization } from "./access-authorization.js"

describe("createApiKeyAccessAuthorization", () => {
  it("maps the normalized API key actor and permission grants", () => {
    const actor = {
      actorType: "api_key",
      apiKeyId: "key_123",
      configId: "org_test",
      environment: "test",
      organizationId: "org_123",
      permissions: {
        workspace: ["update", "read", "read"],
        organization: ["write", "read"],
      },
    } satisfies ApiActorContext

    assert.deepStrictEqual(createApiKeyAccessAuthorization(actor), {
      actor: {
        apiKeyId: "key_123",
        configId: "org_test",
        environment: "test",
        organizationId: "org_123",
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
})
