import type { AiAccessAuthorizationInput } from "../access.js"

export function createAiAuthorization(
  organizationId: string,
  permissionGrants: AiAccessAuthorizationInput["permissionGrants"] = [
    { permissions: ["create"], resource: "ai_generation" },
  ]
): AiAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `key_${organizationId.trim()}`,
      configId: "org_test",
      environment: "test",
      organizationId: organizationId.trim(),
      type: "api_key",
    },
    permissionGrants,
  }
}
