import type { AuditActor } from "@repo/audit"
import type { ApiActorContext } from "@repo/auth"
import { ConnectorsInputError, type ConnectorAccessAuthorizationInput } from "@repo/connectors"
import type { DocumentsAccessAuthorizationInput } from "@repo/documents"
import { Effect } from "effect"

import { ConnectorsOrganizationForbiddenError } from "../errors.js"
import type { CreateConnectorConnectionRequest } from "../schemas.js"

export const assertOrganizationAccessEffect = Effect.fn(
  "api.connectors.service.assertOrganizationAccess"
)(function* (actor: ApiActorContext, organizationId: string) {
  if (actor.organizationId !== organizationId) {
    return yield* Effect.fail(
      new ConnectorsOrganizationForbiddenError({
        actorOrganizationId: actor.organizationId,
        organizationId,
      })
    )
  }
})

export const assertApiCredentialRefSupportedEffect = Effect.fn(
  "api.connectors.service.assertApiCredentialRefSupported"
)(function* (credentialRef: CreateConnectorConnectionRequest["credentialRef"]) {
  if (credentialRef.type === "better_auth_account") {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field: "credentialRef.type",
        message:
          "Organization API connector creation cannot use better_auth_account credential references because they require an explicit user-owned credential grant.",
      })
    )
  }
})

export function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

export function createDocumentAccessAuthorization(
  actor: ApiActorContext
): DocumentsAccessAuthorizationInput {
  return createApiKeyActionAuthorization(actor)
}

export function createConnectorAccessAuthorization(
  actor: ApiActorContext
): ConnectorAccessAuthorizationInput {
  return createApiKeyActionAuthorization(actor)
}

function createApiKeyActionAuthorization(
  actor: ApiActorContext
): DocumentsAccessAuthorizationInput & ConnectorAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: Object.entries(actor.permissions)
      .map(([resource, actions]) => ({
        permissions: [...new Set(actions)].sort(),
        resource,
      }))
      .sort((left, right) => left.resource.localeCompare(right.resource)),
  }
}
