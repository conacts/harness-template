import { defineActionRegistry } from "@repo/actions"
import {
  AccessInputError,
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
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
  return createAuthorizationAccessReaders({
    actionMetadata: input.actionMetadata,
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "document_access",
  })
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
