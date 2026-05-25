import type { EvidenceAccessAuthorizationInput } from "../service/types.js"

export function createEvidenceAuthorization(
  organizationId: string,
  permissionGrants: EvidenceAccessAuthorizationInput["permissionGrants"] = [
    { permissions: ["create", "read", "update"], resource: "evidence_claim" },
    { permissions: ["create", "read"], resource: "evidence_citation" },
  ]
): EvidenceAccessAuthorizationInput {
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
