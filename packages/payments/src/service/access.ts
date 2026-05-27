import {
  actionDefinitionToAccessActionMetadata,
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { paymentsActionManifest } from "../actions.js"
import type { PaymentsAccessAuthorizationInput } from "./types.js"

export type PaymentsActionId = "payments.checkout_session.create" | "payments.status.get"

type RequirePaymentsActionAccessInput = {
  readonly actionId: PaymentsActionId
  readonly authorization: PaymentsAccessAuthorizationInput
  readonly organizationId: string
}

const paymentsActionMetadata = paymentsActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requirePaymentsActionAccessEffect = Effect.fn("payments.service.requireActionAccess")(
  function* (input: RequirePaymentsActionAccessInput) {
    const readers = createPaymentsAccessReaders({
      authorization: input.authorization,
      organizationId: input.organizationId,
    })

    return yield* requireAuthorizedEffect({
      actionId: input.actionId,
      actor: input.authorization.actor,
      organizationId: input.organizationId,
      resource: {
        id: null,
        organizationId: input.organizationId,
        type: resolvePaymentsResourceType(input.actionId),
        workspaceId: null,
      },
    }).pipe(Effect.provide(createAccessReadersLayer(readers)))
  }
)

function createPaymentsAccessReaders(input: {
  readonly authorization: PaymentsAccessAuthorizationInput
  readonly organizationId: string
}): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findPaymentsActionMetadata(query.actionId)),
    },
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "payments_access",
    resources: {
      findResourceEffect: (query) =>
        Effect.sync(() => ({
          id: query.resourceId,
          organizationId: query.organizationId,
          type: query.resourceType,
          workspaceId: null,
        })),
    },
    workspaces: {
      findWorkspaceEffect: () => Effect.succeed(null),
    },
  })
}

function findPaymentsActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return paymentsActionMetadata.find((action) => action.id === actionId) ?? null
}

function resolvePaymentsResourceType(actionId: PaymentsActionId): string {
  switch (actionId) {
    case "payments.checkout_session.create":
      return "billing_checkout_session"
    case "payments.status.get":
      return "billing_status"
  }
}
