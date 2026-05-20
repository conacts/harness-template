import type { ApiActorContext } from "@repo/auth"

export function buildProjectActorContext(
  overrides: Partial<ApiActorContext> = {}
): ApiActorContext {
  return {
    actorType: "api_key",
    apiKeyId: "key_123",
    configId: "org_test",
    environment: "test",
    organizationId: "org_123",
    permissions: {
      organization: ["read", "write"],
    },
    ...overrides,
  }
}

export function buildProjectUserActorContext(
  overrides: Partial<ApiActorContext> = {}
): ApiActorContext {
  return buildProjectActorContext({
    configId: "user_dev",
    environment: "dev",
    organizationId: null,
    ...overrides,
  })
}
