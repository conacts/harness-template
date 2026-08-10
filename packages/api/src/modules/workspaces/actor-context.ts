import { getProductActorId, type ProductActorContext } from "@repo/auth"
import type { WorkspaceActorContext } from "@repo/workspaces"

import { createProductActorAccessAuthorization } from "../../access-authorization.js"

export function createWorkspaceActorContext(actor: ProductActorContext): WorkspaceActorContext {
  const context: WorkspaceActorContext = {
    actorId: getProductActorId(actor),
    actorType: actor.actorType,
    authorization: createProductActorAccessAuthorization(actor),
    organizationId: actor.organizationId,
  }

  return actor.actorType === "api_key"
    ? {
        ...context,
        configId: actor.configId,
        environment: actor.environment,
      }
    : context
}
