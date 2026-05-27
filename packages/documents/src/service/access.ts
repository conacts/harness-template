import { defineActionRegistry } from "@repo/actions"
import {
  AccessInputError,
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
  type AccessAgentPermissionSnapshotRecord,
  type AccessApiKeyScopeRecord,
  type AccessMembershipRecord,
  type AccessPermissionGrant,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { documentActionManifest } from "../actions.js"
import type { DocumentsAccessAuthorizationInput } from "./types.js"

export type DocumentActionId =
  | "documents.chunks.list"
  | "documents.create"
  | "documents.version.create"
  | "documents.version.parse"
  | "documents.version.storage.text.parse"
  | "documents.version.upload.text.create"
  | "documents.version.upload.text.finalize"
  | "documents.version.upload.text.parse"
  | "documents.version.upload.text.reserve"

export type DocumentAccessResourceType = "document" | "document_chunk" | "document_version"

type RequireDocumentAccessInput = {
  readonly actionId: DocumentActionId
  readonly authorization: DocumentsAccessAuthorizationInput | undefined
  readonly organizationId: string
  readonly resourceType: DocumentAccessResourceType
}

export const requireDocumentAccessEffect = Effect.fn("documents.service.requireAccess")(function* (
  input: RequireDocumentAccessInput
) {
  if (!input.authorization) {
    return yield* Effect.fail(
      new AccessInputError({
        field: "authorization",
        message: "Documents action authorization is required.",
      })
    )
  }
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)

  const registry = yield* defineActionRegistry({
    actions: documentActionManifest,
  }).pipe(Effect.orDie)
  const readers = createDocumentAccessReaders({
    actionMetadata: createActionRegistryAccessReader({ registry }),
    authorization: input.authorization,
    organizationId,
  })

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId,
    resource: {
      id: null,
      organizationId,
      type: input.resourceType,
      workspaceId: null,
    },
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createDocumentAccessReaders(input: {
  readonly actionMetadata: AccessActionMetadataReader
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly organizationId: string
}): AccessReaders {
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
            id: `document_access_snapshot_${query.agentRunId}`,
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
            id: `document_access_membership_${query.userId}`,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: {
      findResourceEffect: () => Effect.succeed(null),
    },
    workspaces: {
      findWorkspaceEffect: () => Effect.succeed(null),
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

const normalizeRequiredTextEffect = Effect.fn("documents.service.access.normalizeRequiredText")(
  function* (field: string, value: string) {
    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new AccessInputError({
          field,
          message: `${field} is required.`,
        })
      )
    }

    return normalized
  }
)
