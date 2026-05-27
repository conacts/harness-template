import type { ApiActorContext } from "@repo/auth"
import type { ConnectorsService } from "@repo/connectors"
import { Effect } from "effect"

import type {
  FetchConnectorArtifactRequest,
  FetchConnectorArtifactResponse,
  MaterializeConnectorArtifactRequest,
  MaterializeConnectorArtifactResponse,
} from "../schemas.js"

import {
  assertOrganizationAccessEffect,
  createAuditActor,
  createConnectorAccessAuthorization,
  createDocumentAccessAuthorization,
} from "./context.js"
import {
  serializeConnectorExternalArtifact,
  serializeDocumentVersion,
  serializeStorageObject,
} from "./serializers.js"

export const fetchArtifactEffect = Effect.fn("api.connectors.service.fetchArtifact")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly externalResourceId: string
    readonly values: FetchConnectorArtifactRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const result = yield* connectors.fetchArtifactEffect({
    actor: createAuditActor(actor),
    authorization: createConnectorAccessAuthorization(actor),
    externalResourceId: input.externalResourceId,
    kind: input.values.kind,
    organizationId: input.values.organizationId,
    syncJobId: input.values.syncJobId,
  })

  return {
    artifact: serializeConnectorExternalArtifact(result.artifact),
    contentBase64: result.contentBase64 ?? null,
    contentText: result.contentText ?? null,
  } satisfies FetchConnectorArtifactResponse
})

export const materializeArtifactEffect = Effect.fn("api.connectors.service.materializeArtifact")(
  function* (
    connectors: ConnectorsService,
    actor: ApiActorContext,
    input: {
      readonly externalResourceId: string
      readonly values: MaterializeConnectorArtifactRequest
    }
  ) {
    yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

    const result = yield* connectors.materializeArtifactEffect({
      actor: createAuditActor(actor),
      authorization: createConnectorAccessAuthorization(actor),
      documentAuthorization: createDocumentAccessAuthorization(actor),
      documentId: input.values.documentId,
      externalResourceId: input.externalResourceId,
      kind: input.values.kind,
      organizationId: input.values.organizationId,
      syncJobId: input.values.syncJobId,
    })

    return {
      artifact: serializeConnectorExternalArtifact(result.artifact),
      documentVersion: serializeDocumentVersion(result.documentVersion),
      storageObject: serializeStorageObject(result.storageObject),
    } satisfies MaterializeConnectorArtifactResponse
  }
)
