import { Effect } from "effect"

import type { AttachEvidenceCitationRequest } from "../api-client.js"
import { JourneyAssertionError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  attachEvidenceCitationStep,
  checkConnectorConnectionHealthStep,
  createConnectorConnectionStep,
  createDocumentStep,
  createEvidenceClaimStep,
  fetchConnectorArtifactStep,
  listConnectorExternalResourcesStep,
  listDocumentVersionChunksStep,
  materializeConnectorArtifactStep,
  parseStorageBackedTextDocumentVersionStep,
  startConnectorSyncStep,
  type ConnectorConnectionJourneyStep,
  type ConnectorExternalResourceJourneyStep,
  type ConnectorFetchedArtifactJourneyStep,
  type ConnectorMaterializedArtifactJourneyStep,
  type ConnectorSyncJobJourneyStep,
  type DocumentChunkJourneyStep,
  type DocumentChunkListJourneyStep,
  type DocumentJourneyStep,
  type DocumentSourceSpanJourneyStep,
  type EvidenceCitationJourneyStep,
  type EvidenceClaimJourneyStep,
  type ParsedTextDocumentJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateConnectorMaterializationEvidenceFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateConnectorMaterializationEvidenceFlowResult = {
  readonly chunk: DocumentChunkJourneyStep
  readonly chunks: DocumentChunkListJourneyStep
  readonly citation: EvidenceCitationJourneyStep
  readonly claim: EvidenceClaimJourneyStep
  readonly connection: ConnectorConnectionJourneyStep
  readonly document: DocumentJourneyStep
  readonly fetched: ConnectorFetchedArtifactJourneyStep
  readonly materialized: ConnectorMaterializedArtifactJourneyStep
  readonly parsed: ParsedTextDocumentJourneyStep
  readonly resource: ConnectorExternalResourceJourneyStep
  readonly sourceSpan: DocumentSourceSpanJourneyStep
  readonly syncJob: ConnectorSyncJobJourneyStep
}

export type CreateConnectorMaterializationEvidenceFlow = (
  input: CreateConnectorMaterializationEvidenceFlowInput
) => Effect.Effect<CreateConnectorMaterializationEvidenceFlowResult, JourneyError>

const connectorEvidenceQuote = "All customer data is encrypted at rest and in transit."

export const createConnectorMaterializationEvidenceFlow: CreateConnectorMaterializationEvidenceFlow =
  Effect.fn("journeys.flows.createConnectorMaterializationEvidence")(function* (
    input: CreateConnectorMaterializationEvidenceFlowInput
  ) {
    const { scenario } = input
    const document = yield* runJourneyStepEffect("create connector target document", () =>
      createDocumentStep(scenario.api, {
        organizationId: scenario.organizationId,
        title: "Connector imported policy",
      })
    )
    const createdConnection = yield* runJourneyStepEffect("create mock connector connection", () =>
      createConnectorConnectionStep(scenario.api, {
        credentialRef: {
          id: "mock_fixture",
          type: "test_fixture",
        },
        displayName: "Mock policy drive",
        organizationId: scenario.organizationId,
        providerId: "mock",
      })
    )
    const connection = yield* runJourneyStepEffect("check mock connector health", () =>
      checkConnectorConnectionHealthStep(scenario.api, {
        connectionId: createdConnection.id,
        values: {
          organizationId: scenario.organizationId,
        },
      })
    )
    const syncJob = yield* runJourneyStepEffect("sync mock connector resources", () =>
      startConnectorSyncStep(scenario.api, {
        connectionId: connection.id,
        values: {
          mode: "full",
          organizationId: scenario.organizationId,
        },
      })
    )
    const resources = yield* runJourneyStepEffect("list synced connector resources", () =>
      listConnectorExternalResourcesStep(scenario.api, {
        connectionId: connection.id,
        organizationId: scenario.organizationId,
      })
    )
    const resource = yield* requireConnectorResourceEffect(resources.resources, {
      providerResourceId: "mock_file_security_policy",
    })
    const fetched = yield* runJourneyStepEffect("fetch connector artifact", () =>
      fetchConnectorArtifactStep(scenario.api, {
        externalResourceId: resource.id,
        values: {
          organizationId: scenario.organizationId,
          syncJobId: syncJob.id,
        },
      })
    )
    yield* assertFetchedArtifactContainsQuoteEffect(fetched, {
      quoteText: connectorEvidenceQuote,
    })
    const materialized = yield* runJourneyStepEffect("materialize connector artifact", () =>
      materializeConnectorArtifactStep(scenario.api, {
        externalResourceId: resource.id,
        values: {
          documentId: document.id,
          organizationId: scenario.organizationId,
          syncJobId: syncJob.id,
        },
      })
    )

    scenario.trackStorageObjectId(materialized.storageObject.id)
    yield* assertMaterializedVersionReferencesStorageEffect(materialized)

    const parsed = yield* runJourneyStepEffect("parse connector materialized document", () =>
      parseStorageBackedTextDocumentVersionStep(scenario.api, {
        documentVersionId: materialized.documentVersion.id,
        values: {
          maxChunkCharacters: 120,
          organizationId: scenario.organizationId,
        },
      })
    )
    const chunk = yield* requireMatchingChunkEffect(parsed.chunks, {
      label: "connector parsed chunks",
      quoteText: connectorEvidenceQuote,
    })
    const sourceSpan = yield* requireSourceSpanForChunkEffect(parsed.sourceSpans, {
      chunkId: chunk.id,
      label: "connector parsed source spans",
    })
    const chunks = yield* runJourneyStepEffect("list connector document chunks", () =>
      listDocumentVersionChunksStep(scenario.api, {
        documentVersionId: materialized.documentVersion.id,
        query: {
          limit: 10,
          organizationId: scenario.organizationId,
        },
      })
    )
    const claim = yield* runJourneyStepEffect("create connector evidence claim", () =>
      createEvidenceClaimStep(scenario.api, {
        claimKey: "journey.connector.encryption_at_rest",
        claimText: "Customer data is encrypted at rest and in transit.",
        organizationId: scenario.organizationId,
        sourceResource: {
          id: document.id,
          type: "document",
        },
        workspaceId: scenario.workspaceId,
      })
    )
    const citationValues: AttachEvidenceCitationRequest = {
      organizationId: scenario.organizationId,
      quoteHash: "sha256:journey-connector-evidence-quote",
      quoteText: connectorEvidenceQuote,
      relation: "supports",
      source: {
        documentChunkId: chunk.id,
        documentId: document.id,
        documentSourceSpanId: sourceSpan.id,
        documentVersionId: materialized.documentVersion.id,
      },
    }
    const citation = yield* runJourneyStepEffect("attach connector evidence citation", () =>
      attachEvidenceCitationStep(scenario.api, {
        evidenceClaimId: claim.id,
        values: citationValues,
      })
    )

    return {
      chunk,
      chunks,
      citation,
      claim,
      connection,
      document,
      fetched,
      materialized,
      parsed,
      resource,
      sourceSpan,
      syncJob,
    }
  })

function requireConnectorResourceEffect(
  resources: readonly ConnectorExternalResourceJourneyStep[],
  input: {
    readonly providerResourceId: string
  }
): Effect.Effect<ConnectorExternalResourceJourneyStep, JourneyAssertionError> {
  const resource = resources.find(
    (candidate) => candidate.providerResourceId === input.providerResourceId
  )

  if (resource) {
    return Effect.succeed(resource)
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: resources.map((candidate) => candidate.providerResourceId),
      expectation: input.providerResourceId,
      label: "connector resources",
    })
  )
}

function assertFetchedArtifactContainsQuoteEffect(
  fetched: ConnectorFetchedArtifactJourneyStep,
  input: {
    readonly quoteText: string
  }
): Effect.Effect<void, JourneyAssertionError> {
  if (fetched.status === "available" && fetched.contentText?.includes(input.quoteText)) {
    return Effect.void
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: {
        contentText: fetched.contentText,
        status: fetched.status,
      },
      expectation: `available fetched artifact containing ${input.quoteText}`,
      label: "connector fetched artifact",
    })
  )
}

function requireMatchingChunkEffect(
  chunks: readonly DocumentChunkJourneyStep[],
  input: {
    readonly label: string
    readonly quoteText: string
  }
): Effect.Effect<DocumentChunkJourneyStep, JourneyAssertionError> {
  const chunk = chunks.find((candidate) => candidate.contentText.includes(input.quoteText))

  if (chunk) {
    return Effect.succeed(chunk)
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: chunks.map((candidate) => candidate.contentText),
      expectation: `chunk containing ${input.quoteText}`,
      label: input.label,
    })
  )
}

function requireSourceSpanForChunkEffect(
  sourceSpans: readonly DocumentSourceSpanJourneyStep[],
  input: {
    readonly chunkId: string
    readonly label: string
  }
): Effect.Effect<DocumentSourceSpanJourneyStep, JourneyAssertionError> {
  const sourceSpan = sourceSpans.find((candidate) => candidate.documentChunkId === input.chunkId)

  if (sourceSpan) {
    return Effect.succeed(sourceSpan)
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: sourceSpans.map((candidate) => candidate.documentChunkId),
      expectation: `source span for chunk ${input.chunkId}`,
      label: input.label,
    })
  )
}

function assertMaterializedVersionReferencesStorageEffect(
  materialized: ConnectorMaterializedArtifactJourneyStep
): Effect.Effect<void, JourneyAssertionError> {
  if (materialized.documentVersion.storageObjectId === materialized.storageObject.id) {
    return Effect.void
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: {
        storageObjectId: materialized.storageObject.id,
        versionStorageObjectId: materialized.documentVersion.storageObjectId,
      },
      expectation: "connector document version references materialized storage object",
      label: "connector materialized document version",
    })
  )
}
