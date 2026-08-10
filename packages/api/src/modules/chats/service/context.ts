import type { ApiActorContext } from "@repo/auth"
import type { ChatActor, ChatOrganizationContext } from "@repo/chat"
import { Effect } from "effect"

import { createProductActorAccessAuthorization } from "../../../access-authorization.js"
import { ChatOrganizationRequiredError } from "../errors.js"

export const createChatContextEffect = Effect.fn("api.chats.service.createChatContext")(function* (
  actor: ApiActorContext
) {
  if (actor.organizationId === null || actor.organizationId.length === 0) {
    return yield* Effect.fail(new ChatOrganizationRequiredError())
  }

  return {
    actor: createChatActor(actor),
    authorization: createProductActorAccessAuthorization(actor),
    organizationId: actor.organizationId,
  } satisfies ChatOrganizationContext
})

function createChatActor(actor: ApiActorContext): ChatActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}
