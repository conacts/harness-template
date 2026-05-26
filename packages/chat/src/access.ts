import {
  actionDefinitionToAccessActionMetadata,
  type AccessActorInput,
  type AccessActionMetadataRecord,
  type AccessAgentPermissionSnapshotRecord,
  type AccessApiKeyScopeRecord,
  type AccessMembershipRecord,
  type AccessPermissionGrant,
  type AccessReaders,
  createAccessReadersLayer,
  requireAuthorizedEffect,
} from "@repo/access"
import { Effect } from "effect"

import { chatActionManifest } from "./actions.js"

export type ChatActionId =
  | "chats.archive"
  | "chats.attachment.attach"
  | "chats.citation.record"
  | "chats.create"
  | "chats.get"
  | "chats.list"
  | "chats.message.post"
  | "chats.messages.list"
  | "chats.participant.add"
  | "chats.stream.cancel"
  | "chats.stream.complete"
  | "chats.stream.fail"
  | "chats.stream.start"

export type ChatAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

type RequireChatActionAccessInput = {
  readonly actionId: ChatActionId
  readonly authorization: ChatAccessAuthorizationInput
  readonly organizationId: string
  readonly workspaceId: string | null
}

const chatActionMetadata = chatActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireChatActionAccessEffect = Effect.fn("chat.service.requireActionAccess")(
  function* (input: RequireChatActionAccessInput) {
    const readers = createChatAccessReaders(input.authorization)

    return yield* requireAuthorizedEffect({
      actionId: input.actionId,
      actor: input.authorization.actor,
      organizationId: input.organizationId,
      resource: {
        id: null,
        organizationId: input.organizationId,
        type: "chat",
        workspaceId: input.workspaceId,
      },
      workspaceId: input.workspaceId,
    }).pipe(Effect.provide(createAccessReadersLayer(readers)))
  }
)

function createChatAccessReaders(authorization: ChatAccessAuthorizationInput): AccessReaders {
  const actor = authorization.actor
  const permissionGrants = normalizePermissionGrants(authorization.permissionGrants ?? [])

  return {
    actions: {
      getActionMetadataEffect: (query) => Effect.sync(() => findChatActionMetadata(query.actionId)),
    },
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "agent" ||
            actor.agentRunId !== query.agentRunId ||
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            allowedActionIds: [...(authorization.allowedActionIds ?? [])],
            agentRunId: query.agentRunId,
            id: `chat_access_snapshot_${query.agentRunId}`,
            organizationId: query.organizationId,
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
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: actor.configId ?? null,
            environment: actor.environment ?? null,
            organizationId: query.organizationId,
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
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            id: `chat_access_membership_${query.userId}`,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: {
      findResourceEffect: () => Effect.sync(() => null),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        Effect.sync(() => ({
          id: query.workspaceId,
          name: null,
          organizationId: query.organizationId,
          slug: null,
        })),
    },
  }
}

function findChatActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return chatActionMetadata.find((action) => action.id === actionId) ?? null
}

function normalizePermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}
