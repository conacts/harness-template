import type {
  EvidenceCitationRecord,
  EvidenceCitationSourceRecord,
  EvidenceClaimRecord,
} from "../../repository.js"
import { evidenceTestDate } from "../types.js"

export function buildEvidenceClaimRecord(
  overrides: Partial<EvidenceClaimRecord> = {}
): EvidenceClaimRecord {
  return {
    aiGenerationId: null,
    claimKey: "answer.1",
    claimText: "Vendor encrypts customer data at rest.",
    confidenceScore: null,
    createdAt: evidenceTestDate,
    createdByUserId: "user_1",
    id: "eclaim_test",
    organizationId: "org_test",
    sourceResourceId: "answer_1",
    sourceResourceType: "sec1_answer",
    supportStatus: "unassessed",
    updatedAt: evidenceTestDate,
    workspaceId: "workspace_test",
    ...overrides,
  }
}

export function buildEvidenceCitationRecord(
  overrides: Partial<EvidenceCitationRecord> = {}
): EvidenceCitationRecord {
  return {
    aiGenerationId: null,
    createdAt: evidenceTestDate,
    documentChunkId: "docchunk_test",
    documentId: "doc_test",
    documentSourceSpanId: "docspan_test",
    documentVersionId: "docver_test",
    evidenceClaimId: "eclaim_test",
    id: "ecite_test",
    organizationId: "org_test",
    quoteHash: "sha256:test",
    quoteText: "Customer data is encrypted at rest.",
    relation: "supports",
    workspaceId: "workspace_test",
    ...overrides,
  }
}

export function buildEvidenceCitationSourceRecord(
  overrides: Partial<EvidenceCitationSourceRecord> = {}
): EvidenceCitationSourceRecord {
  return {
    documentChunkId: "docchunk_test",
    documentId: "doc_test",
    documentSourceSpanId: "docspan_test",
    documentVersionId: "docver_test",
    organizationId: "org_test",
    ...overrides,
  }
}
