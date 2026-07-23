import { Effect } from "effect"

import type {
  CheckConnectorConnectionHealthRequest,
  ConnectorExternalResourceListQuery,
  CreateConnectorConnectionRequest,
  FetchConnectorArtifactRequest,
  JourneyApiClient,
  MaterializeConnectorArtifactRequest,
  StartConnectorSyncRequest,
} from "../api-client.js"
import {
  decodeRecordEffect,
  readNullableStringFieldEffect,
  readNumberFieldEffect,
  readRecordArrayFieldEffect,
  readRecordFieldEffect,
  readStringFieldEffect,
  type JsonRecord,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"
import type { DocumentStorageObjectJourneyStep, DocumentVersionJourneyStep } from "./documents.js"

export type ConnectorConnectionJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly providerId: string
  readonly status: string
}

export type ConnectorSyncJobJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly resourceCount: number
  readonly status: string
}

export type ConnectorExternalResourceJourneyStep = {
  readonly displayName: string
  readonly id: string
  readonly mimeType: string | null
  readonly organizationId: string
  readonly providerResourceId: string
}

export type ConnectorExternalResourceListJourneyStep = {
  readonly resources: ConnectorExternalResourceJourneyStep[]
  readonly total: number
}

export type ConnectorMaterializedArtifactJourneyStep = {
  readonly artifactId: string
  readonly documentVersion: DocumentVersionJourneyStep
  readonly storageObject: DocumentStorageObjectJourneyStep
}

export type ConnectorFetchedArtifactJourneyStep = {
  readonly artifactId: string
  readonly contentText: string | null
  readonly contentType: string
  readonly status: string
}

export type ConnectorMaterializationMutationStateJourneyStep = {
  readonly auditActions: string[]
  readonly connectorArtifactIds: string[]
  readonly documentVersionIds: string[]
  readonly storageObjectIds: string[]
}

export async function createConnectorConnectionStep(
  api: JourneyApiClient,
  input: CreateConnectorConnectionRequest
): Promise<ConnectorConnectionJourneyStep> {
  const response = await api.createConnectorConnection(input)

  return Effect.runPromise(parseConnectorConnectionEffect(response, "createConnector response"))
}

export async function checkConnectorConnectionHealthStep(
  api: JourneyApiClient,
  input: {
    readonly connectionId: string
    readonly values: CheckConnectorConnectionHealthRequest
  }
): Promise<ConnectorConnectionJourneyStep> {
  const response = await api.checkConnectorConnectionHealth(
    {
      connectionId: input.connectionId,
    },
    input.values
  )

  return Effect.runPromise(
    parseConnectorConnectionEffect(response, "checkConnectorConnectionHealth response")
  )
}

export async function startConnectorSyncStep(
  api: JourneyApiClient,
  input: {
    readonly connectionId: string
    readonly values: StartConnectorSyncRequest
  }
): Promise<ConnectorSyncJobJourneyStep> {
  const response = await api.startConnectorSync(
    {
      connectionId: input.connectionId,
    },
    input.values
  )

  return Effect.runPromise(parseConnectorSyncJobEffect(response, "startConnectorSync response"))
}

export async function listConnectorExternalResourcesStep(
  api: JourneyApiClient,
  query: ConnectorExternalResourceListQuery
): Promise<ConnectorExternalResourceListJourneyStep> {
  const response = await api.listConnectorExternalResources(query)

  return Effect.runPromise(parseConnectorExternalResourceListEffect(response))
}

export async function materializeConnectorArtifactStep(
  api: JourneyApiClient,
  input: {
    readonly externalResourceId: string
    readonly values: MaterializeConnectorArtifactRequest
  }
): Promise<ConnectorMaterializedArtifactJourneyStep> {
  const response = await api.materializeConnectorArtifact(
    {
      externalResourceId: input.externalResourceId,
    },
    input.values
  )

  return Effect.runPromise(parseConnectorMaterializedArtifactEffect(response))
}

export async function fetchConnectorArtifactStep(
  api: JourneyApiClient,
  input: {
    readonly externalResourceId: string
    readonly values: FetchConnectorArtifactRequest
  }
): Promise<ConnectorFetchedArtifactJourneyStep> {
  const response = await api.fetchConnectorArtifact(
    {
      externalResourceId: input.externalResourceId,
    },
    input.values
  )

  return Effect.runPromise(parseConnectorFetchedArtifactEffect(response))
}

export async function getConnectorMaterializationMutationStateStep(input: {
  readonly organizationId: string
}): Promise<ConnectorMaterializationMutationStateJourneyStep> {
  const { pool } = await import("@repo/db/client")
  const [artifacts, storageObjects, documentVersions, auditEvents] = await Promise.all([
    pool.query<{ id: string }>(
      'select "id" from "connector_external_artifact" where "organization_id" = $1 order by "created_at" asc, "id" asc',
      [input.organizationId]
    ),
    pool.query<{ id: string }>(
      'select "id" from "storage_object" where "organization_id" = $1 order by "created_at" asc, "id" asc',
      [input.organizationId]
    ),
    pool.query<{ id: string }>(
      'select "id" from "document_version" where "organization_id" = $1 order by "created_at" asc, "id" asc',
      [input.organizationId]
    ),
    pool.query<{ action: string }>(
      'select "action" from "audit_event" where "organization_id" = $1 and ("action" = $2 or "action" = $3) order by "created_at" asc, "id" asc',
      [input.organizationId, "connector.artifact.fetched", "document.version.created"]
    ),
  ])

  return {
    auditActions: auditEvents.rows.map((row) => row.action),
    connectorArtifactIds: artifacts.rows.map((row) => row.id),
    documentVersionIds: documentVersions.rows.map((row) => row.id),
    storageObjectIds: storageObjects.rows.map((row) => row.id),
  }
}

function parseConnectorConnectionEffect(
  value: unknown,
  label: string
): Effect.Effect<ConnectorConnectionJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const record = yield* decodeRecordEffect(value, label)

    return {
      id: yield* readStringFieldEffect(record, "id", label),
      organizationId: yield* readStringFieldEffect(record, "organizationId", label),
      providerId: yield* readStringFieldEffect(record, "providerId", label),
      status: yield* readStringFieldEffect(record, "status", label),
    }
  })
}

function parseConnectorSyncJobEffect(
  value: unknown,
  label: string
): Effect.Effect<ConnectorSyncJobJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const record = yield* decodeRecordEffect(value, label)

    return {
      id: yield* readStringFieldEffect(record, "id", label),
      organizationId: yield* readStringFieldEffect(record, "organizationId", label),
      resourceCount: yield* readNumberFieldEffect(record, "resourceCount", label),
      status: yield* readStringFieldEffect(record, "status", label),
    }
  })
}

function parseConnectorExternalResourceListEffect(
  value: unknown
): Effect.Effect<ConnectorExternalResourceListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "connector resources response")
    const records = yield* readRecordArrayFieldEffect(response, "resources", "connectorResources")

    return {
      resources: yield* Effect.all(
        records.map((record) =>
          parseConnectorExternalResourceEffect(record, "connectorResources.resource")
        )
      ),
      total: yield* readNumberFieldEffect(response, "total", "connectorResources"),
    }
  })
}

function parseConnectorExternalResourceEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<ConnectorExternalResourceJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      displayName: yield* readStringFieldEffect(record, "displayName", label),
      id: yield* readStringFieldEffect(record, "id", label),
      mimeType: yield* readNullableStringFieldEffect(record, "mimeType", label),
      organizationId: yield* readStringFieldEffect(record, "organizationId", label),
      providerResourceId: yield* readStringFieldEffect(record, "providerResourceId", label),
    }
  })
}

function parseConnectorMaterializedArtifactEffect(
  value: unknown
): Effect.Effect<ConnectorMaterializedArtifactJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "materializeConnectorArtifact response")
    const artifact = yield* readRecordFieldEffect(
      response,
      "artifact",
      "materializedConnectorArtifact"
    )

    return {
      artifactId: yield* readStringFieldEffect(artifact, "id", "materializedConnectorArtifact"),
      documentVersion: yield* parseDocumentVersionEffect(
        yield* readRecordFieldEffect(response, "documentVersion", "materializedConnectorArtifact")
      ),
      storageObject: yield* parseStorageObjectEffect(
        yield* readRecordFieldEffect(response, "storageObject", "materializedConnectorArtifact")
      ),
    }
  })
}

function parseConnectorFetchedArtifactEffect(
  value: unknown
): Effect.Effect<ConnectorFetchedArtifactJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "fetchConnectorArtifact response")
    const artifact = yield* readRecordFieldEffect(response, "artifact", "fetchedConnectorArtifact")

    return {
      artifactId: yield* readStringFieldEffect(artifact, "id", "fetchedConnectorArtifact"),
      contentText: yield* readNullableStringFieldEffect(
        response,
        "contentText",
        "fetchedConnectorArtifact"
      ),
      contentType: yield* readStringFieldEffect(
        artifact,
        "contentType",
        "fetchedConnectorArtifact"
      ),
      status: yield* readStringFieldEffect(artifact, "status", "fetchedConnectorArtifact"),
    }
  })
}

function parseDocumentVersionEffect(
  record: JsonRecord
): Effect.Effect<DocumentVersionJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      documentId: yield* readStringFieldEffect(record, "documentId", "documentVersion"),
      id: yield* readStringFieldEffect(record, "id", "documentVersion"),
      organizationId: yield* readStringFieldEffect(record, "organizationId", "documentVersion"),
      sourceType: yield* readStringFieldEffect(record, "sourceType", "documentVersion"),
      storageObjectId: yield* readNullableStringFieldEffect(
        record,
        "storageObjectId",
        "documentVersion"
      ),
    }
  })
}

function parseStorageObjectEffect(
  record: JsonRecord
): Effect.Effect<DocumentStorageObjectJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      byteSize: yield* readNumberFieldEffect(record, "byteSize", "storageObject"),
      contentType: yield* readStringFieldEffect(record, "contentType", "storageObject"),
      id: yield* readStringFieldEffect(record, "id", "storageObject"),
      objectKey: yield* readStringFieldEffect(record, "objectKey", "storageObject"),
      organizationId: yield* readNullableStringFieldEffect(
        record,
        "organizationId",
        "storageObject"
      ),
      status: yield* readStringFieldEffect(record, "status", "storageObject"),
    }
  })
}
