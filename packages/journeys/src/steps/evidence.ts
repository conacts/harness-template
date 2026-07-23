import { Effect } from "effect"

import type {
  AttachEvidenceCitationRequest,
  CreateEvidenceClaimRequest,
  EvidenceClaimBundleQuery,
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

export type EvidenceSourceResourceJourneyStep = {
  readonly id: string
  readonly type: string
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

export type EvidenceCitationMutationStateJourneyStep = {
  readonly auditActions: string[]
  readonly citationIds: string[]
}

export type EvidenceClaimBundleJourneyStep = {
  readonly citationCount: number
  readonly citations: EvidenceCitationJourneyStep[]
  readonly claim: EvidenceClaimJourneyStep
  readonly sourceResource: EvidenceSourceResourceJourneyStep | null
  readonly supportStatus: string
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

export async function getEvidenceClaimBundleStep(
  api: JourneyApiClient,
  input: {
    readonly evidenceClaimId: string
    readonly query: EvidenceClaimBundleQuery
  }
): Promise<EvidenceClaimBundleJourneyStep> {
  const bundle = await api.getEvidenceClaimBundle(
    {
      evidenceClaimId: input.evidenceClaimId,
    },
    input.query
  )

  return Effect.runPromise(parseEvidenceClaimBundleEffect(bundle))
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

export async function getEvidenceCitationMutationStateStep(input: {
  readonly evidenceClaimId: string
  readonly organizationId: string
}): Promise<EvidenceCitationMutationStateJourneyStep> {
  const { pool } = await import("@repo/db/client")
  const [citations, auditEvents] = await Promise.all([
    pool.query<{ id: string }>(
      'select "id" from "evidence_citation" where "organization_id" = $1 and "evidence_claim_id" = $2 order by "created_at" asc, "id" asc',
      [input.organizationId, input.evidenceClaimId]
    ),
    pool.query<{ action: string }>(
      'select "action" from "audit_event" where "organization_id" = $1 and "action" = $2 order by "created_at" asc, "id" asc',
      [input.organizationId, "evidence.citation.attached"]
    ),
  ])

  return {
    auditActions: auditEvents.rows.map((row) => row.action),
    citationIds: citations.rows.map((row) => row.id),
  }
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

function parseEvidenceClaimBundleEffect(
  value: unknown
): Effect.Effect<EvidenceClaimBundleJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const bundle = yield* decodeRecordEffect(value, "getEvidenceClaimBundle response")
    const citationRecords = yield* readRecordArrayFieldEffect(
      bundle,
      "citations",
      "evidenceClaimBundle"
    )
    const sourceResource = yield* readNullableRecordFieldEffect(
      bundle,
      "sourceResource",
      "evidenceClaimBundle"
    )

    return {
      citationCount: yield* readNumberFieldEffect(bundle, "citationCount", "evidenceClaimBundle"),
      citations: yield* Effect.all(
        citationRecords.map((citation) =>
          parseEvidenceCitationEffect(citation, "evidenceClaimBundle.citation")
        )
      ),
      claim: yield* parseEvidenceClaimEffect(
        yield* readRecordFieldEffect(bundle, "claim", "evidenceClaimBundle"),
        "evidenceClaimBundle.claim"
      ),
      sourceResource: sourceResource
        ? yield* parseEvidenceSourceResourceEffect(
            sourceResource,
            "evidenceClaimBundle.sourceResource"
          )
        : null,
      supportStatus: yield* readStringFieldEffect(bundle, "supportStatus", "evidenceClaimBundle"),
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

function parseEvidenceSourceResourceEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<EvidenceSourceResourceJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      id: yield* readStringFieldEffect(record, "id", label),
      type: yield* readStringFieldEffect(record, "type", label),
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
