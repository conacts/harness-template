import type { AccessPermissionGrant } from "@repo/access"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import type { ChatActor, ChatOrganizationContext } from "@repo/chat"
import { Effect } from "effect"

import { ChatOrganizationRequiredError } from "../errors.js"

export const createChatContextEffect = Effect.fn("api.chats.service.createChatContext")(function* (
  actor: ApiActorContext
) {
  if (actor.organizationId === null || actor.organizationId.length === 0) {
    return yield* Effect.fail(new ChatOrganizationRequiredError())
  }

  return {
    actor: createChatActor(actor),
    authorization: {
      actor: {
        apiKeyId: actor.apiKeyId,
        configId: actor.configId,
        environment: actor.environment,
        organizationId: actor.organizationId,
        type: "api_key",
      },
      permissionGrants: createAccessPermissionGrants(actor.permissions),
    },
    organizationId: actor.organizationId,
  } satisfies ChatOrganizationContext
})

function createChatActor(actor: ApiActorContext): ChatActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createAccessPermissionGrants(
  permissions: ApiPermissionSet
): readonly AccessPermissionGrant[] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}
