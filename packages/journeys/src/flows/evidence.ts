import { Effect } from "effect"

import { decodeRecordEffect, readStringFieldEffect } from "../assertions.js"
import type { AttachEvidenceCitationRequest } from "../api-client.js"
import { JourneyAssertionError, JourneyHttpError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  attachEvidenceCitationStep,
  createDocumentStep,
  createEvidenceClaimStep,
  createTextDocumentVersionStep,
  getEvidenceClaimBundleStep,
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
  type EvidenceClaimBundleJourneyStep,
  type EvidenceClaimJourneyStep,
  type EvidenceClaimListJourneyStep,
  type ParsedTextDocumentJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateEvidenceSupportFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateEvidenceSupportFlowResult = {
  readonly bundle: EvidenceClaimBundleJourneyStep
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
  readonly duplicateCitationConflict: ExpectedJourneyApiFailure
  readonly unchangedSupportConflict: ExpectedJourneyApiFailure
  readonly version: DocumentVersionJourneyStep
}

export type CreateEvidenceSupportFlow = (
  input: CreateEvidenceSupportFlowInput
) => Effect.Effect<CreateEvidenceSupportFlowResult, JourneyError>

const evidenceFixtureText =
  "Customer data is encrypted at rest. Encryption keys are rotated regularly."

type ExpectedJourneyApiFailure = {
  readonly code: string
  readonly status: number
}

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
  const citationValues: AttachEvidenceCitationRequest = {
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
  }
  const citation = yield* runJourneyStepEffect("attach evidence citation", () =>
    attachEvidenceCitationStep(scenario.api, {
      evidenceClaimId: claim.id,
      values: citationValues,
    })
  )
  const duplicateCitationConflict = yield* expectJourneyApiFailureEffect(
    yield* expectRejectedJourneyStepEffect("reject duplicate evidence citation", () =>
      attachEvidenceCitationStep(scenario.api, {
        evidenceClaimId: claim.id,
        values: citationValues,
      })
    ),
    {
      code: "EVIDENCE_CITATION_CONFLICT",
      label: "duplicate evidence citation response",
      status: 409,
    }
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
  const unchangedSupportConflict = yield* expectJourneyApiFailureEffect(
    yield* expectRejectedJourneyStepEffect("reject unchanged evidence support update", () =>
      updateEvidenceSupportStatusStep(scenario.api, {
        evidenceClaimId: claim.id,
        values: {
          confidenceScore: 95,
          organizationId: scenario.organizationId,
          supportStatus: "supported",
        },
      })
    ),
    {
      code: "EVIDENCE_CLAIM_UNCHANGED",
      label: "unchanged evidence support response",
      status: 409,
    }
  )
  const bundle = yield* runJourneyStepEffect("get evidence claim bundle", () =>
    getEvidenceClaimBundleStep(scenario.api, {
      evidenceClaimId: claim.id,
      query: {
        organizationId: scenario.organizationId,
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
    bundle,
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
    duplicateCitationConflict,
    unchangedSupportConflict,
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

function expectRejectedJourneyStepEffect<A>(
  operation: string,
  step: () => Promise<A>
): Effect.Effect<JourneyError, JourneyError> {
  return runJourneyStepEffect(operation, step).pipe(
    Effect.matchEffect({
      onFailure: (error) => Effect.succeed(error),
      onSuccess: (actual) =>
        Effect.fail(
          new JourneyAssertionError({
            actual,
            expectation: "failed journey step",
            label: operation,
          })
        ),
    })
  )
}

function expectJourneyApiFailureEffect(
  error: JourneyError,
  input: {
    readonly code: string
    readonly label: string
    readonly status: number
  }
): Effect.Effect<ExpectedJourneyApiFailure, JourneyError> {
  return Effect.gen(function* () {
    if (!(error instanceof JourneyHttpError)) {
      return yield* Effect.fail(
        new JourneyAssertionError({
          actual: error,
          expectation: `HTTP ${input.status} response`,
          label: input.label,
        })
      )
    }

    if (error.status !== input.status) {
      return yield* Effect.fail(
        new JourneyAssertionError({
          actual: error.status,
          expectation: `HTTP ${input.status}`,
          label: input.label,
        })
      )
    }

    const body = yield* Effect.try({
      try: () => JSON.parse(error.body),
      catch: (cause) =>
        new JourneyAssertionError({
          actual: cause,
          expectation: "JSON error body",
          label: input.label,
        }),
    })
    const record = yield* decodeRecordEffect(body, input.label)
    const code = yield* readStringFieldEffect(record, "code", input.label)

    if (code !== input.code) {
      return yield* Effect.fail(
        new JourneyAssertionError({
          actual: code,
          expectation: input.code,
          label: input.label,
        })
      )
    }

    return {
      code,
      status: error.status,
    }
  })
}
