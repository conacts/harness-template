import { Effect } from "effect"

import type {
  EvidenceCitationRecord,
  EvidenceCitationSourceRecord,
  EvidenceClaimRecord,
  EvidenceRepository,
} from "../../repository.js"
import {
  buildEvidenceCitationRecord,
  buildEvidenceCitationSourceRecord,
  buildEvidenceClaimRecord,
} from "../factories/index.js"
import { createMemoryEvidenceRepository } from "../repository.js"
import type { EvidenceScenarioCleanupHint, EvidenceScenarioResourceReference } from "../types.js"
import { evidenceTestDate } from "../types.js"

export type CreateSupportedEvidenceClaimScenarioOptions = {
  readonly citationId?: string
  readonly claimId?: string
  readonly claimText?: string
  readonly organizationId?: string
  readonly repository?: EvidenceRepository
  readonly source?: EvidenceCitationSourceRecord
  readonly workspaceId?: string | null
}

export class EvidenceScenarioInputError extends Error {
  readonly field: string

  constructor(input: { readonly field: string; readonly message: string }) {
    super(input.message)
    this.name = "EvidenceScenarioInputError"
    this.field = input.field
  }
}

export type SupportedEvidenceClaimScenario = {
  readonly citation: EvidenceCitationRecord
  readonly cleanupHints: readonly EvidenceScenarioCleanupHint[]
  readonly claim: EvidenceClaimRecord
  readonly organizationId: string
  readonly repository: EvidenceRepository
  readonly resources: readonly EvidenceScenarioResourceReference[]
  readonly source: EvidenceCitationSourceRecord
  readonly workspaceId: string | null
}

export const createSupportedEvidenceClaimScenarioEffect = Effect.fn(
  "evidence.testing.scenarios.createSupportedClaim"
)(function* (options: CreateSupportedEvidenceClaimScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_evidence_scenario"
  const workspaceId =
    options.workspaceId === undefined ? "workspace_evidence_scenario" : options.workspaceId
  const claimId = options.claimId ?? "eclaim_evidence_scenario"
  const citationId = options.citationId ?? "ecite_evidence_scenario"
  const source =
    options.source ??
    buildEvidenceCitationSourceRecord({
      documentChunkId: "docchunk_evidence_scenario",
      documentId: "doc_evidence_scenario",
      documentSourceSpanId: "docspan_evidence_scenario",
      documentVersionId: "docver_evidence_scenario",
      organizationId,
    })

  yield* validateEvidenceScenarioSourceEffect({
    organizationId,
    source,
  })

  const repository =
    options.repository ??
    createMemoryEvidenceRepository({
      sources: [source],
      workspaceLinks:
        workspaceId !== null && workspaceId.length > 0 ? [{ id: workspaceId, organizationId }] : [],
    })

  const claim = yield* repository.createEvidenceClaimEffect(
    buildEvidenceClaimRecord({
      claimKey: "security.encryption_at_rest",
      claimText: options.claimText ?? "Customer data is encrypted at rest.",
      id: claimId,
      organizationId,
      sourceResourceId: "answer_evidence_scenario",
      sourceResourceType: "sec1_answer",
      supportStatus: "unassessed",
      workspaceId,
    })
  )
  const citation = yield* repository.createEvidenceCitationEffect(
    buildEvidenceCitationRecord({
      documentChunkId: source.documentChunkId,
      documentId: source.documentId,
      documentSourceSpanId: source.documentSourceSpanId,
      documentVersionId: source.documentVersionId,
      evidenceClaimId: claim.id,
      id: citationId,
      organizationId,
      quoteHash: "sha256:evidence-scenario-quote",
      quoteText: "Encryption is enabled for customer data at rest.",
      relation: "supports",
      workspaceId,
    })
  )
  const supportedClaim =
    (yield* repository.updateEvidenceClaimSupportStatusEffect({
      evidenceClaimId: claim.id,
      organizationId,
      values: {
        confidenceScore: 0.98,
        supportStatus: "supported",
        updatedAt: evidenceTestDate,
      },
    })) ?? claim

  return {
    citation,
    cleanupHints: createSupportedEvidenceClaimCleanupHints({
      citation,
      claim: supportedClaim,
    }),
    claim: supportedClaim,
    organizationId,
    repository,
    resources: createSupportedEvidenceClaimResources({
      citation,
      claim: supportedClaim,
      source,
    }),
    source,
    workspaceId,
  } satisfies SupportedEvidenceClaimScenario
})

function validateEvidenceScenarioSourceEffect(input: {
  readonly organizationId: string
  readonly source: EvidenceCitationSourceRecord
}): Effect.Effect<void, EvidenceScenarioInputError> {
  if (input.source.organizationId !== input.organizationId) {
    return Effect.fail(
      new EvidenceScenarioInputError({
        field: "source.organizationId",
        message: "Evidence scenario source must belong to the scenario organization.",
      })
    )
  }

  return Effect.void
}

function createSupportedEvidenceClaimResources(input: {
  readonly citation: EvidenceCitationRecord
  readonly claim: EvidenceClaimRecord
  readonly source: EvidenceCitationSourceRecord
}): readonly EvidenceScenarioResourceReference[] {
  return [
    scenarioResource("evidence_claim", input.claim.id),
    scenarioResource("evidence_citation", input.citation.id),
    scenarioResource("evidence_citation_source", createSourceReferenceId(input.source)),
  ]
}

function createSupportedEvidenceClaimCleanupHints(input: {
  readonly citation: EvidenceCitationRecord
  readonly claim: EvidenceClaimRecord
}): readonly EvidenceScenarioCleanupHint[] {
  return [
    scenarioCleanupHint(10, "delete", "evidence_citation", input.citation.id),
    scenarioCleanupHint(20, "delete", "evidence_claim", input.claim.id),
  ]
}

function createSourceReferenceId(source: EvidenceCitationSourceRecord): string {
  return [
    source.documentId,
    source.documentVersionId,
    source.documentChunkId,
    source.documentSourceSpanId ?? "none",
  ].join(":")
}

function scenarioResource(
  resourceType: string,
  resourceId: string,
  label?: string | null
): EvidenceScenarioResourceReference {
  return {
    label: label ?? null,
    resourceId,
    resourceType,
  }
}

function scenarioCleanupHint(
  order: number,
  operation: EvidenceScenarioCleanupHint["operation"],
  resourceType: string,
  resourceId: string
): EvidenceScenarioCleanupHint {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}
