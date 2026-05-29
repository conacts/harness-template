import { defineActionRegistry } from "@repo/actions"
import {
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
  AccessReaderError,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { exportActionManifest } from "../actions.js"
import type { ExportArtifactRecord, ExportsRepository } from "../repository/index.js"
import type { ExportAccessAuthorizationInput } from "./types.js"

type ExportLifecycleActionId =
  | "exports.complete"
  | "exports.create"
  | "exports.fail"
  | "exports.get"
  | "exports.list"

type RequireExportAccessInput = {
  readonly actionId: ExportLifecycleActionId
  readonly authorization: ExportAccessAuthorizationInput
  readonly exportArtifact?: ExportArtifactRecord | null
  readonly organizationId: string
  readonly repository: ExportsRepository
  readonly workspaceId: string | null
}

type RequireExportActionAccessInput = Omit<RequireExportAccessInput, "actionId">

const requireExportAccessEffect = Effect.fn("exports.service.requireAccess")(function* (
  input: RequireExportAccessInput
) {
  const registry = yield* defineActionRegistry({
    actions: exportActionManifest,
  }).pipe(Effect.orDie)
  const readers = createExportAccessReaders({
    actionMetadata: createActionRegistryAccessReader({ registry }),
    ...input,
  })

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId: input.organizationId,
    resource: {
      id: input.exportArtifact?.id ?? null,
      organizationId: input.organizationId,
      type: "export_artifact",
      workspaceId: input.workspaceId,
    },
    workspaceId: input.workspaceId,
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

export const requireCreateExportAccessEffect = Effect.fn("exports.service.requireCreateAccess")(
  function* (input: RequireExportActionAccessInput) {
    return yield* requireExportAccessEffect({
      actionId: "exports.create",
      ...input,
    })
  }
)

export const requireCompleteExportAccessEffect = Effect.fn("exports.service.requireCompleteAccess")(
  function* (input: RequireExportActionAccessInput) {
    return yield* requireExportAccessEffect({
      actionId: "exports.complete",
      ...input,
    })
  }
)

export const requireFailExportAccessEffect = Effect.fn("exports.service.requireFailAccess")(
  function* (input: RequireExportActionAccessInput) {
    return yield* requireExportAccessEffect({
      actionId: "exports.fail",
      ...input,
    })
  }
)

export const requireGetExportAccessEffect = Effect.fn("exports.service.requireGetAccess")(
  function* (input: RequireExportActionAccessInput) {
    return yield* requireExportAccessEffect({
      actionId: "exports.get",
      ...input,
    })
  }
)

export const requireListExportsAccessEffect = Effect.fn("exports.service.requireListAccess")(
  function* (input: RequireExportActionAccessInput) {
    return yield* requireExportAccessEffect({
      actionId: "exports.list",
      ...input,
    })
  }
)

function createExportAccessReaders(
  input: RequireExportAccessInput & {
    readonly actionMetadata: AccessActionMetadataReader
  }
): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: input.actionMetadata,
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "export_access",
    resources: {
      findResourceEffect: (query) =>
        Effect.sync(() => {
          const exportArtifact = input.exportArtifact

          if (
            !exportArtifact ||
            query.resourceType !== "export_artifact" ||
            query.resourceId !== exportArtifact.id ||
            query.organizationId !== exportArtifact.organizationId
          ) {
            return null
          }

          return {
            id: exportArtifact.id,
            organizationId: exportArtifact.organizationId,
            type: "export_artifact",
            workspaceId: exportArtifact.workspaceId ?? null,
          }
        }),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        input.repository
          .exportWorkspaceBelongsToOrganizationEffect({
            organizationId: query.organizationId,
            workspaceId: query.workspaceId,
          })
          .pipe(
            Effect.map((belongsToOrganization) =>
              belongsToOrganization
                ? {
                    id: query.workspaceId,
                    name: null,
                    organizationId: query.organizationId,
                    slug: null,
                  }
                : null
            ),
            Effect.mapError(
              (cause) =>
                new AccessReaderError({
                  cause,
                  operation: "exportsWorkspaceBelongsToOrganization",
                })
            )
          ),
    },
  })
}
