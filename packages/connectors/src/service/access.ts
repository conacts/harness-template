import {
  AccessInputError,
  actionDefinitionToAccessActionMetadata,
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { connectorActionManifest } from "../actions.js"
import type { ConnectorAccessAuthorizationInput } from "./types.js"

export type ConnectorActionId =
  | "connectors.artifact.fetch"
  | "connectors.artifact.materialize"
  | "connectors.connection.create"
  | "connectors.connection.get"
  | "connectors.connection.health_check"
  | "connectors.connection.list"
  | "connectors.resources.list"
  | "connectors.sync.start"

type ConnectorAccessResourceType =
  | "connector_connection"
  | "connector_external_artifact"
  | "connector_external_resource"
  | "connector_sync_job"
  | "document_version"
  | "storage_object"

type RequireConnectorActionAccessInput = {
  readonly actionId: ConnectorActionId
  readonly authorization: ConnectorAccessAuthorizationInput | undefined
  readonly organizationId: string
  readonly resourceType: ConnectorAccessResourceType
}

const connectorActionMetadata = connectorActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireConnectorActionAccessEffect = Effect.fn(
  "connectors.service.requireActionAccess"
)(function* (input: RequireConnectorActionAccessInput) {
  if (!input.authorization) {
    return yield* Effect.fail(
      new AccessInputError({
        field: "authorization",
        message: "Connector action authorization is required.",
      })
    )
  }

  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const readers = createConnectorAccessReaders(input.authorization, organizationId)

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

function createConnectorAccessReaders(
  authorization: ConnectorAccessAuthorizationInput,
  organizationId: string
): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findConnectorActionMetadata(query.actionId)),
    },
    authorization,
    organizationId,
    recordIdPrefix: "connector_access",
  })
}

function findConnectorActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return connectorActionMetadata.find((action) => action.id === actionId) ?? null
}

const normalizeRequiredTextEffect = Effect.fn("connectors.service.access.normalizeRequiredText")(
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
