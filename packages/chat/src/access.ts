import {
  actionDefinitionToAccessActionMetadata,
  type AccessActorInput,
  type AccessActionMetadataRecord,
  type AccessPermissionGrant,
  type AccessReaders,
  createAuthorizationAccessReaders,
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
    const readers = createChatAccessReaders({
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
        type: "chat",
        workspaceId: input.workspaceId,
      },
      workspaceId: input.workspaceId,
    }).pipe(Effect.provide(createAccessReadersLayer(readers)))
  }
)

function createChatAccessReaders(input: {
  readonly authorization: ChatAccessAuthorizationInput
  readonly organizationId: string
}): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: {
      getActionMetadataEffect: (query) => Effect.sync(() => findChatActionMetadata(query.actionId)),
    },
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "chat_access",
    workspaces: {
      findWorkspaceEffect: (query) =>
        Effect.sync(() => ({
          id: query.workspaceId,
          name: null,
          organizationId: query.organizationId,
          slug: null,
        })),
    },
  })
}

function findChatActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return chatActionMetadata.find((action) => action.id === actionId) ?? null
}
