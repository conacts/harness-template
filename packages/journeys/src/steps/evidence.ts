import { Effect } from "effect"

import type {
  AttachEvidenceCitationRequest,
  CreateEvidenceClaimRequest,
  EvidenceCitationListQuery,
  EvidenceClaimListQuery,
  EvidenceOrganizationQuery,
  JourneyApiClient,
  UpdateEvidenceSupportStatusRequest,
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

export type EvidenceClaimJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly sourceResourceId: string | null
  readonly sourceResourceType: string | null
  readonly supportStatus: string
  readonly workspaceId: string | null
}

export type EvidenceCitationJourneyStep = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId: string | null
  readonly documentVersionId: string
  readonly evidenceClaimId: string
  readonly id: string
  readonly organizationId: string
  readonly relation: string
}

export type EvidenceClaimListJourneyStep = {
  readonly claims: EvidenceClaimJourneyStep[]
  readonly total: number
}

export type EvidenceCitationListJourneyStep = {
  readonly citations: EvidenceCitationJourneyStep[]
  readonly total: number
}

export async function createEvidenceClaimStep(
  api: JourneyApiClient,
  input: CreateEvidenceClaimRequest
): Promise<EvidenceClaimJourneyStep> {
  const claim = await api.createEvidenceClaim(input)

  return Effect.runPromise(parseEvidenceClaimEffect(claim, "createEvidenceClaim response"))
}

export async function getEvidenceClaimStep(
  api: JourneyApiClient,
  input: {
    readonly evidenceClaimId: string
    readonly query: EvidenceOrganizationQuery
  }
): Promise<EvidenceClaimJourneyStep> {
  const claim = await api.getEvidenceClaim(
    {
      evidenceClaimId: input.evidenceClaimId,
    },
    input.query
  )

  return Effect.runPromise(parseEvidenceClaimEffect(claim, "getEvidenceClaim response"))
}

export async function listEvidenceClaimsStep(
  api: JourneyApiClient,
  query: EvidenceClaimListQuery
): Promise<EvidenceClaimListJourneyStep> {
  const response = await api.listEvidenceClaims(query)

  return Effect.runPromise(parseEvidenceClaimListEffect(response))
}

export async function attachEvidenceCitationStep(
  api: JourneyApiClient,
  input: {
    readonly evidenceClaimId: string
    readonly values: AttachEvidenceCitationRequest
  }
): Promise<EvidenceCitationJourneyStep> {
  const citation = await api.attachEvidenceCitation(
    {
      evidenceClaimId: input.evidenceClaimId,
    },
    input.values
  )

  return Effect.runPromise(parseEvidenceCitationEffect(citation, "attachEvidenceCitation response"))
}

export async function listEvidenceCitationsStep(
  api: JourneyApiClient,
  input: {
    readonly evidenceClaimId: string
    readonly query: EvidenceCitationListQuery
  }
): Promise<EvidenceCitationListJourneyStep> {
  const response = await api.listEvidenceCitations(
    {
      evidenceClaimId: input.evidenceClaimId,
    },
    input.query
  )

  return Effect.runPromise(parseEvidenceCitationListEffect(response))
}

export async function updateEvidenceSupportStatusStep(
  api: JourneyApiClient,
  input: {
    readonly evidenceClaimId: string
    readonly values: UpdateEvidenceSupportStatusRequest
  }
): Promise<EvidenceClaimJourneyStep> {
  const claim = await api.updateEvidenceSupportStatus(
    {
      evidenceClaimId: input.evidenceClaimId,
    },
    input.values
  )

  return Effect.runPromise(parseEvidenceClaimEffect(claim, "updateEvidenceSupportStatus response"))
}

function parseEvidenceClaimListEffect(
  value: unknown
): Effect.Effect<EvidenceClaimListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listEvidenceClaims response")
    const claimRecords = yield* readRecordArrayFieldEffect(response, "claims", "evidenceClaims")

    return {
      claims: yield* Effect.all(
        claimRecords.map((claim) => parseEvidenceClaimEffect(claim, "evidenceClaims.claim"))
      ),
      total: yield* readNumberFieldEffect(response, "total", "evidenceClaims"),
    }
  })
}

function parseEvidenceCitationListEffect(
  value: unknown
): Effect.Effect<EvidenceCitationListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listEvidenceCitations response")
    const citationRecords = yield* readRecordArrayFieldEffect(
      response,
      "citations",
      "evidenceCitations"
    )

    return {
      citations: yield* Effect.all(
        citationRecords.map((citation) =>
          parseEvidenceCitationEffect(citation, "evidenceCitations.citation")
        )
      ),
      total: yield* readNumberFieldEffect(response, "total", "evidenceCitations"),
    }
  })
}

function parseEvidenceClaimEffect(
  value: unknown,
  label: string
): Effect.Effect<EvidenceClaimJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const claim = yield* decodeRecordEffect(value, label)
    const sourceResource = yield* readNullableRecordFieldEffect(
      claim,
      "sourceResource",
      "evidenceClaim"
    )

    return {
      id: yield* readStringFieldEffect(claim, "id", "evidenceClaim"),
      organizationId: yield* readStringFieldEffect(claim, "organizationId", "evidenceClaim"),
      sourceResourceId: sourceResource
        ? yield* readStringFieldEffect(sourceResource, "id", "evidenceClaim.sourceResource")
        : null,
      sourceResourceType: sourceResource
        ? yield* readStringFieldEffect(sourceResource, "type", "evidenceClaim.sourceResource")
        : null,
      supportStatus: yield* readStringFieldEffect(claim, "supportStatus", "evidenceClaim"),
      workspaceId: yield* readNullableStringFieldEffect(claim, "workspaceId", "evidenceClaim"),
    }
  })
}

function parseEvidenceCitationEffect(
  value: unknown,
  label: string
): Effect.Effect<EvidenceCitationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const citation = yield* decodeRecordEffect(value, label)
    const source = yield* readRecordFieldEffect(citation, "source", "evidenceCitation")

    return {
      documentChunkId: yield* readStringFieldEffect(
        source,
        "documentChunkId",
        "evidenceCitation.source"
      ),
      documentId: yield* readStringFieldEffect(source, "documentId", "evidenceCitation.source"),
      documentSourceSpanId: yield* readNullableStringFieldEffect(
        source,
        "documentSourceSpanId",
        "evidenceCitation.source"
      ),
      documentVersionId: yield* readStringFieldEffect(
        source,
        "documentVersionId",
        "evidenceCitation.source"
      ),
      evidenceClaimId: yield* readStringFieldEffect(
        citation,
        "evidenceClaimId",
        "evidenceCitation"
      ),
      id: yield* readStringFieldEffect(citation, "id", "evidenceCitation"),
      organizationId: yield* readStringFieldEffect(citation, "organizationId", "evidenceCitation"),
      relation: yield* readStringFieldEffect(citation, "relation", "evidenceCitation"),
    }
  })
}

function readNullableRecordFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<JsonRecord | null, JourneyDecodeError> {
  if (record[field] === null) {
    return Effect.succeed(null)
  }

  return readRecordFieldEffect(record, field, label)
}
