import {
  actionDefinitionToAccessActionMetadata,
  AccessReaderError,
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { workspaceActionManifest } from "./actions.js"
import type { WorkspaceAccessAuthorizationInput } from "./actors.js"
import type { WorkspaceServiceError } from "./errors.js"
import type { WorkspaceRepository } from "./repository.js"

export type WorkspaceActionId =
  | "workspaces.create"
  | "workspaces.delete"
  | "workspaces.get"
  | "workspaces.list"
  | "workspaces.update"

type RequireWorkspaceActionAccessInput = {
  readonly actionId: WorkspaceActionId
  readonly authorization: WorkspaceAccessAuthorizationInput
  readonly getRepositoryEffect: () => Effect.Effect<WorkspaceRepository, WorkspaceServiceError>
  readonly organizationId: string
  readonly workspaceId?: string | null
}

const workspaceActionMetadata = workspaceActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireWorkspaceActionAccessEffect = Effect.fn(
  "workspaces.service.requireActionAccess"
)(function* (input: RequireWorkspaceActionAccessInput) {
  const readers = createWorkspaceAccessReaders({
    authorization: input.authorization,
    getRepositoryEffect: input.getRepositoryEffect,
    organizationId: input.organizationId,
  })

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId: input.organizationId,
    resource: {
      id: input.workspaceId ?? null,
      organizationId: input.organizationId,
      type: "workspace",
      workspaceId: input.workspaceId ?? null,
    },
    workspaceId: input.workspaceId ?? null,
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createWorkspaceAccessReaders(input: {
  readonly authorization: WorkspaceAccessAuthorizationInput
  readonly getRepositoryEffect: () => Effect.Effect<WorkspaceRepository, WorkspaceServiceError>
  readonly organizationId: string
}): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findWorkspaceActionMetadata(query.actionId)),
    },
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "workspace_access",
    resources: {
      findResourceEffect: (query) =>
        Effect.sync(() => {
          if (query.resourceType !== "workspace") {
            return null
          }

          return {
            id: query.resourceId,
            organizationId: query.organizationId,
            type: "workspace",
            workspaceId: query.resourceId,
          }
        }),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        Effect.gen(function* () {
          const repository = yield* input
            .getRepositoryEffect()
            .pipe(
              Effect.mapError((cause) =>
                createWorkspaceAccessReaderError(cause, "workspaces.getRepositoryForAccess")
              )
            )
          const workspace = yield* repository
            .findWorkspaceByIdEffect({
              organizationId: query.organizationId,
              workspaceId: query.workspaceId,
            })
            .pipe(
              Effect.mapError((cause) =>
                createWorkspaceAccessReaderError(cause, "workspaces.findWorkspaceForAccess")
              )
            )

          return workspace
            ? {
                id: workspace.id,
                name: workspace.name,
                organizationId: workspace.organizationId,
                slug: workspace.slug,
              }
            : null
        }),
    },
  })
}

function findWorkspaceActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return workspaceActionMetadata.find((action) => action.id === actionId) ?? null
}

function createWorkspaceAccessReaderError(cause: unknown, operation: string): AccessReaderError {
  return new AccessReaderError({
    cause,
    operation,
  })
}
