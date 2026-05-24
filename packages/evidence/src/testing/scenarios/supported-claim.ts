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

export type SupportedEvidenceClaimScenario = {
  readonly citation: EvidenceCitationRecord
  readonly claim: EvidenceClaimRecord
  readonly repository: EvidenceRepository
  readonly source: EvidenceCitationSourceRecord
}

export const createSupportedEvidenceClaimScenarioEffect = Effect.fn(
  "evidence.testing.scenarios.createSupportedClaim"
)(function* (options: CreateSupportedEvidenceClaimScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_evidence_scenario"
  const workspaceId = options.workspaceId ?? "workspace_evidence_scenario"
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
  const repository =
    options.repository ??
    createMemoryEvidenceRepository({
      sources: [source],
      workspaceLinks: workspaceId ? [{ id: workspaceId, organizationId }] : [],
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
    claim: supportedClaim,
    repository,
    source,
  } satisfies SupportedEvidenceClaimScenario
})
