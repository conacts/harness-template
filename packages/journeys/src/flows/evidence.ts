import { Effect } from "effect"

import { JourneyAssertionError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  attachEvidenceCitationStep,
  createDocumentStep,
  createEvidenceClaimStep,
  createTextDocumentVersionStep,
  listDocumentVersionChunksStep,
  listEvidenceCitationsStep,
  listEvidenceClaimsStep,
  parseTextDocumentVersionStep,
  updateEvidenceSupportStatusStep,
  type DocumentChunkJourneyStep,
  type DocumentChunkListJourneyStep,
  type DocumentJourneyStep,
  type DocumentSourceSpanJourneyStep,
  type DocumentVersionJourneyStep,
  type EvidenceCitationJourneyStep,
  type EvidenceCitationListJourneyStep,
  type EvidenceClaimJourneyStep,
  type EvidenceClaimListJourneyStep,
  type ParsedTextDocumentJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateEvidenceSupportFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateEvidenceSupportFlowResult = {
  readonly citation: EvidenceCitationJourneyStep
  readonly citations: EvidenceCitationListJourneyStep
  readonly claim: EvidenceClaimJourneyStep
  readonly claims: EvidenceClaimListJourneyStep
  readonly chunk: DocumentChunkJourneyStep
  readonly chunks: DocumentChunkListJourneyStep
  readonly document: DocumentJourneyStep
  readonly parsed: ParsedTextDocumentJourneyStep
  readonly sourceSpan: DocumentSourceSpanJourneyStep
  readonly supportedClaim: EvidenceClaimJourneyStep
  readonly version: DocumentVersionJourneyStep
}

export type CreateEvidenceSupportFlow = (
  input: CreateEvidenceSupportFlowInput
) => Effect.Effect<CreateEvidenceSupportFlowResult, JourneyError>

const evidenceFixtureText =
  "Customer data is encrypted at rest. Encryption keys are rotated regularly."

export const createEvidenceSupportFlow: CreateEvidenceSupportFlow = Effect.fn(
  "journeys.flows.createEvidenceSupport"
)(function* (input: CreateEvidenceSupportFlowInput) {
  const { scenario } = input
  const document = yield* runJourneyStepEffect("create evidence document", () =>
    createDocumentStep(scenario.api, {
      organizationId: scenario.organizationId,
      title: "Evidence journey source",
    })
  )
  const version = yield* runJourneyStepEffect("create evidence document version", () =>
    createTextDocumentVersionStep(scenario.api, {
      documentId: document.id,
      values: {
        contentText: evidenceFixtureText,
        organizationId: scenario.organizationId,
        originalFilename: "evidence-journey.txt",
      },
    })
  )
  const parsed = yield* runJourneyStepEffect("parse evidence document version", () =>
    parseTextDocumentVersionStep(scenario.api, {
      documentVersionId: version.id,
      values: {
        contentText: evidenceFixtureText,
        maxChunkCharacters: 120,
        organizationId: scenario.organizationId,
      },
    })
  )
  const chunk = yield* requireFirstJourneyRecordEffect(parsed.chunks, {
    label: "parsed chunks",
  })
  const sourceSpan = yield* requireFirstJourneyRecordEffect(parsed.sourceSpans, {
    label: "parsed source spans",
  })
  const chunks = yield* runJourneyStepEffect("list parsed document chunks", () =>
    listDocumentVersionChunksStep(scenario.api, {
      documentVersionId: version.id,
      query: {
        limit: 10,
        organizationId: scenario.organizationId,
      },
    })
  )
  const claim = yield* runJourneyStepEffect("create evidence claim", () =>
    createEvidenceClaimStep(scenario.api, {
      claimKey: "journey.encryption_at_rest",
      claimText: "Customer data is encrypted at rest.",
      organizationId: scenario.organizationId,
      sourceResource: {
        id: document.id,
        type: "document",
      },
      workspaceId: scenario.workspaceId,
    })
  )
  const citation = yield* runJourneyStepEffect("attach evidence citation", () =>
    attachEvidenceCitationStep(scenario.api, {
      evidenceClaimId: claim.id,
      values: {
        organizationId: scenario.organizationId,
        quoteHash: "sha256:journey-evidence-quote",
        quoteText: "Customer data is encrypted at rest.",
        relation: "supports",
        source: {
          documentChunkId: chunk.id,
          documentId: document.id,
          documentSourceSpanId: sourceSpan.id,
          documentVersionId: version.id,
        },
      },
    })
  )
  const supportedClaim = yield* runJourneyStepEffect("update evidence support status", () =>
    updateEvidenceSupportStatusStep(scenario.api, {
      evidenceClaimId: claim.id,
      values: {
        confidenceScore: 95,
        organizationId: scenario.organizationId,
        supportStatus: "supported",
      },
    })
  )
  const claims = yield* runJourneyStepEffect("list evidence claims", () =>
    listEvidenceClaimsStep(scenario.api, {
      organizationId: scenario.organizationId,
      sourceResourceId: document.id,
      sourceResourceType: "document",
      supportStatus: "supported",
      workspaceId: scenario.workspaceId,
    })
  )
  const citations = yield* runJourneyStepEffect("list evidence citations", () =>
    listEvidenceCitationsStep(scenario.api, {
      evidenceClaimId: claim.id,
      query: {
        organizationId: scenario.organizationId,
      },
    })
  )

  return {
    citation,
    citations,
    claim,
    claims,
    chunk,
    chunks,
    document,
    parsed,
    sourceSpan,
    supportedClaim,
    version,
  }
})

function requireFirstJourneyRecordEffect<T>(
  records: readonly T[],
  input: {
    readonly label: string
  }
): Effect.Effect<T, JourneyAssertionError> {
  const record = records[0]

  if (!record) {
    return Effect.fail(
      new JourneyAssertionError({
        actual: records,
        expectation: "at least one record",
        label: input.label,
      })
    )
  }

  return Effect.succeed(record)
}
