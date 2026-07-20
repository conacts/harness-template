import {
  actionDefinitionToAccessActionMetadata,
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessReaders,
} from "@repo/access"
import type { WorkspaceAccessAuthorizationInput } from "@repo/workspaces"
import { Effect } from "effect"

import { dashboardActionManifest } from "./actions.js"

type DashboardActionId = "dashboard.read"

type RequireDashboardActionAccessInput = {
  readonly actionId: DashboardActionId
  readonly authorization: WorkspaceAccessAuthorizationInput
  readonly organizationId: string
}

const dashboardActionMetadata = dashboardActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireDashboardActionAccessEffect = Effect.fn(
  "api.dashboard.service.requireActionAccess"
)(function* (input: RequireDashboardActionAccessInput) {
  const readers = createDashboardAccessReaders({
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
      type: "dashboard",
      workspaceId: null,
    },
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createDashboardAccessReaders(input: {
  readonly authorization: WorkspaceAccessAuthorizationInput
  readonly organizationId: string
}): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findDashboardActionMetadata(query.actionId)),
    },
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "dashboard_access",
  })
}

function findDashboardActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return dashboardActionMetadata.find((action) => action.id === actionId) ?? null
}
