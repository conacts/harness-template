import { defineActionRegistry } from "@repo/actions"
import {
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
  type AccessAgentPermissionSnapshotRecord,
  type AccessApiKeyScopeRecord,
  type AccessMembershipRecord,
  type AccessPermissionGrant,
  AccessReaderError,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { exportActionManifest } from "../actions.js"
import type { ExportArtifactRecord, ExportsRepository } from "../repository/index.js"
import type { ExportAccessAuthorizationInput } from "./types.js"

type ExportLifecycleActionId = "exports.complete" | "exports.create" | "exports.fail"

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

function createExportAccessReaders(
  input: RequireExportAccessInput & {
    readonly actionMetadata: AccessActionMetadataReader
  }
): AccessReaders {
  const permissionGrants = normalizePermissionGrants(input.authorization.permissionGrants ?? [])
  const actor = input.authorization.actor

  return {
    actions: input.actionMetadata,
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "agent" ||
            actor.agentRunId !== query.agentRunId ||
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            allowedActionIds: [...(input.authorization.allowedActionIds ?? [])],
            agentRunId: query.agentRunId,
            id: `export_access_snapshot_${query.agentRunId}`,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            workspaceId: actor.workspaceId ?? null,
          } satisfies AccessAgentPermissionSnapshotRecord
        }),
    },
    apiKeyScopes: {
      getApiKeyScopeEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "api_key" ||
            actor.apiKeyId !== query.apiKeyId ||
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: actor.configId ?? null,
            environment: actor.environment ?? null,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            workspaceId: actor.workspaceId ?? null,
          } satisfies AccessApiKeyScopeRecord
        }),
    },
    memberships: {
      findMembershipEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "user" ||
            actor.userId !== query.userId ||
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            id: `export_access_membership_${query.userId}`,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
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
  }
}

function normalizePermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}
