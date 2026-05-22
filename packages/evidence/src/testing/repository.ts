import { Effect } from "effect"

import type {
  CreateEvidenceCitationRecordInput,
  CreateEvidenceClaimRecordInput,
  EvidenceCitationRecord,
  EvidenceCitationSourceRecord,
  EvidenceClaimRecord,
  EvidenceRepository,
  GetEvidenceCitationSourceRecordInput,
  ListEvidenceCitationRecordsInput,
  ListEvidenceClaimRecordsInput,
  UpdateEvidenceClaimSupportStatusRecordInput,
} from "../repository.js"
import { evidenceTestDate } from "./types.js"

export type CreateMemoryEvidenceRepositoryOptions = {
  readonly citations?: readonly EvidenceCitationRecord[]
  readonly claims?: readonly EvidenceClaimRecord[]
  readonly now?: () => Date
  readonly sources?: readonly EvidenceCitationSourceRecord[]
}

export function createMemoryEvidenceRepository(
  options: CreateMemoryEvidenceRepositoryOptions = {}
): EvidenceRepository {
  const now = options.now ?? (() => evidenceTestDate)
  const claims = new Map<string, EvidenceClaimRecord>(
    (options.claims ?? []).map((record) => [record.id, record])
  )
  const citations = new Map<string, EvidenceCitationRecord>(
    (options.citations ?? []).map((record) => [record.id, record])
  )
  const sources = new Map<string, EvidenceCitationSourceRecord>(
    (options.sources ?? []).map((record) => [createSourceKey(record), record])
  )

  return {
    createEvidenceCitationEffect: (input) =>
      Effect.sync(() => {
        const record = createEvidenceCitationRecord(input, now())

        citations.set(record.id, record)

        return record
      }),
    createEvidenceClaimEffect: (input) =>
      Effect.sync(() => {
        const record = createEvidenceClaimRecord(input, now())

        claims.set(record.id, record)

        return record
      }),
    getEvidenceCitationSourceEffect: (input) =>
      Effect.sync(() => sources.get(createSourceLookupKey(input)) ?? null),
    getEvidenceClaimEffect: (input) =>
      Effect.sync(() => {
        const record = claims.get(input.evidenceClaimId)

        if (record?.organizationId !== input.organizationId) {
          return null
        }

        return record
      }),
    listEvidenceCitationsEffect: (input) =>
      Effect.sync(() =>
        [...citations.values()]
          .filter((record) => matchesCitationInput(record, input))
          .sort(sortCitationsAscending)
          .slice(0, input.limit)
      ),
    listEvidenceClaimsEffect: (input) =>
      Effect.sync(() =>
        [...claims.values()]
          .filter((record) => matchesClaimInput(record, input))
          .sort(sortClaimsDescending)
          .slice(0, input.limit)
      ),
    updateEvidenceClaimSupportStatusEffect: (input) =>
      Effect.sync(() => {
        const existing = claims.get(input.evidenceClaimId)

        if (existing?.organizationId !== input.organizationId) {
          return null
        }

        const updated = updateEvidenceClaimRecord(existing, input)

        claims.set(updated.id, updated)

        return updated
      }),
  }
}

export function createEvidenceCitationSourceRecord(
  input: EvidenceCitationSourceRecord
): EvidenceCitationSourceRecord {
  return input
}

function createEvidenceClaimRecord(
  input: CreateEvidenceClaimRecordInput,
  createdAt: Date
): EvidenceClaimRecord {
  return {
    aiGenerationId: input.aiGenerationId ?? null,
    claimKey: input.claimKey ?? null,
    claimText: input.claimText,
    confidenceScore: input.confidenceScore ?? null,
    createdAt: input.createdAt ?? createdAt,
    createdByUserId: input.createdByUserId ?? null,
    id: input.id,
    organizationId: input.organizationId,
    sourceResourceId: input.sourceResourceId ?? null,
    sourceResourceType: input.sourceResourceType ?? null,
    supportStatus: input.supportStatus ?? "unassessed",
    updatedAt: input.updatedAt ?? createdAt,
    workspaceId: input.workspaceId ?? null,
  }
}

function createEvidenceCitationRecord(
  input: CreateEvidenceCitationRecordInput,
  createdAt: Date
): EvidenceCitationRecord {
  return {
    aiGenerationId: input.aiGenerationId ?? null,
    createdAt: input.createdAt ?? createdAt,
    documentChunkId: input.documentChunkId,
    documentId: input.documentId,
    documentSourceSpanId: input.documentSourceSpanId ?? null,
    documentVersionId: input.documentVersionId,
    evidenceClaimId: input.evidenceClaimId,
    id: input.id,
    organizationId: input.organizationId,
    quoteHash: input.quoteHash ?? null,
    quoteText: input.quoteText ?? null,
    relation: input.relation,
    workspaceId: input.workspaceId ?? null,
  }
}

function updateEvidenceClaimRecord(
  existing: EvidenceClaimRecord,
  input: UpdateEvidenceClaimSupportStatusRecordInput
): EvidenceClaimRecord {
  return {
    ...existing,
    confidenceScore:
      input.values.confidenceScore === undefined
        ? existing.confidenceScore
        : input.values.confidenceScore,
    supportStatus: input.values.supportStatus,
    updatedAt: input.values.updatedAt ?? existing.updatedAt,
  }
}

function matchesClaimInput(
  record: EvidenceClaimRecord,
  input: ListEvidenceClaimRecordsInput
): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (input.workspaceId && record.workspaceId !== input.workspaceId) {
    return false
  }

  if (input.sourceResourceType && record.sourceResourceType !== input.sourceResourceType) {
    return false
  }

  if (input.sourceResourceId && record.sourceResourceId !== input.sourceResourceId) {
    return false
  }

  if (input.supportStatus && record.supportStatus !== input.supportStatus) {
    return false
  }

  return true
}

function matchesCitationInput(
  record: EvidenceCitationRecord,
  input: ListEvidenceCitationRecordsInput
): boolean {
  return (
    record.organizationId === input.organizationId &&
    record.evidenceClaimId === input.evidenceClaimId
  )
}

function sortClaimsDescending(left: EvidenceClaimRecord, right: EvidenceClaimRecord): number {
  const createdAtDifference = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return right.updatedAt.getTime() - left.updatedAt.getTime()
}

function sortCitationsAscending(
  left: EvidenceCitationRecord,
  right: EvidenceCitationRecord
): number {
  return left.createdAt.getTime() - right.createdAt.getTime()
}

function createSourceKey(input: EvidenceCitationSourceRecord): string {
  return [
    input.organizationId,
    input.documentId,
    input.documentVersionId,
    input.documentChunkId,
    input.documentSourceSpanId ?? "",
  ].join(":")
}

function createSourceLookupKey(input: GetEvidenceCitationSourceRecordInput): string {
  return [
    input.organizationId,
    input.documentId,
    input.documentVersionId,
    input.documentChunkId,
    input.documentSourceSpanId ?? "",
  ].join(":")
}
