import type { AuditActor } from "@repo/audit"
import type { ApiActorContext } from "@repo/auth"
import { Effect } from "effect"

import { ExportsOrganizationForbiddenError } from "../errors.js"

export const assertOrganizationAccessEffect = Effect.fn(
  "api.exports.service.assertOrganizationAccess"
)(function* (actor: ApiActorContext, organizationId: string) {
  if (actor.organizationId !== organizationId) {
    return yield* Effect.fail(
      new ExportsOrganizationForbiddenError({
        actorOrganizationId: actor.organizationId,
        organizationId,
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
