import type { InferSelectModel } from "drizzle-orm"
import type { Effect } from "effect"

import { evidenceCitation, evidenceClaim } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import type { EvidenceCitationConflictError, EvidenceRepositoryError } from "../errors.js"
import type { EvidenceCitationRelation, EvidenceClaimSupportStatus } from "../evidence.js"

export type EvidenceClaimRecord = InferSelectModel<typeof evidenceClaim>
export type EvidenceCitationRecord = InferSelectModel<typeof evidenceCitation>

export type EvidenceCitationSourceRecord = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId: string | null
  readonly documentVersionId: string
  readonly organizationId: string
}

export type EvidenceOrganizationLinkRecordInput = {
  readonly id: string
  readonly organizationId: string
}

export type EvidenceDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select" | "update">

export type CreateEvidenceClaimRecordInput = {
  readonly aiGenerationId?: string | null
  readonly claimKey?: string | null
  readonly claimText: string
  readonly confidenceScore?: number | null
  readonly createdAt?: Date
  readonly createdByUserId?: string | null
  readonly id: string
  readonly organizationId: string
  readonly sourceResourceId?: string | null
  readonly sourceResourceType?: string | null
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly updatedAt?: Date
  readonly workspaceId?: string | null
}

export type GetEvidenceClaimRecordInput = {
  readonly evidenceClaimId: string
  readonly organizationId: string
  readonly workspaceId?: string
}

export type ListEvidenceClaimRecordsInput = {
  readonly limit: number
  readonly organizationId: string
  readonly sourceResourceId?: string
  readonly sourceResourceType?: string
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly workspaceId?: string
}

export type UpdateEvidenceClaimSupportStatusRecordInput = {
  readonly evidenceClaimId: string
  readonly organizationId: string
  readonly values: {
    readonly confidenceScore?: number | null
    readonly supportStatus: EvidenceClaimSupportStatus
    readonly updatedAt?: Date
  }
}

export type CreateEvidenceCitationRecordInput = {
  readonly aiGenerationId?: string | null
  readonly createdAt?: Date
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly documentVersionId: string
  readonly evidenceClaimId: string
  readonly id: string
  readonly organizationId: string
  readonly quoteHash?: string | null
  readonly quoteText?: string | null
  readonly relation: EvidenceCitationRelation
  readonly workspaceId?: string | null
}

export type ListEvidenceCitationRecordsInput = {
  readonly evidenceClaimId: string
  readonly limit?: number
  readonly organizationId: string
}

export type GetEvidenceCitationRecordInput = {
  readonly evidenceCitationId: string
  readonly organizationId: string
  readonly workspaceId?: string
}

export type GetEvidenceCitationSourceRecordInput = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly documentVersionId: string
  readonly organizationId: string
}

export type GetEvidenceCitationBySourceRecordInput = {
  readonly documentChunkId: string
  readonly documentSourceSpanId?: string | null
  readonly evidenceClaimId: string
  readonly organizationId: string
  readonly relation: EvidenceCitationRelation
}

export type EvidenceCitationWriteError = EvidenceCitationConflictError | EvidenceRepositoryError

export type EvidenceRepository = {
  readonly createEvidenceCitationEffect: (
    input: CreateEvidenceCitationRecordInput
  ) => Effect.Effect<EvidenceCitationRecord, EvidenceCitationWriteError>
  readonly createEvidenceClaimEffect: (
    input: CreateEvidenceClaimRecordInput
  ) => Effect.Effect<EvidenceClaimRecord, EvidenceRepositoryError>
  readonly evidenceAiGenerationBelongsToOrganizationEffect: (
    input: EvidenceOrganizationLinkRecordInput
  ) => Effect.Effect<boolean, EvidenceRepositoryError>
  readonly evidenceWorkspaceBelongsToOrganizationEffect: (
    input: EvidenceOrganizationLinkRecordInput
  ) => Effect.Effect<boolean, EvidenceRepositoryError>
  readonly getEvidenceCitationBySourceEffect: (
    input: GetEvidenceCitationBySourceRecordInput
  ) => Effect.Effect<EvidenceCitationRecord | null, EvidenceRepositoryError>
  readonly getEvidenceCitationEffect: (
    input: GetEvidenceCitationRecordInput
  ) => Effect.Effect<EvidenceCitationRecord | null, EvidenceRepositoryError>
  readonly getEvidenceCitationSourceEffect: (
    input: GetEvidenceCitationSourceRecordInput
  ) => Effect.Effect<EvidenceCitationSourceRecord | null, EvidenceRepositoryError>
  readonly getEvidenceClaimEffect: (
    input: GetEvidenceClaimRecordInput
  ) => Effect.Effect<EvidenceClaimRecord | null, EvidenceRepositoryError>
  readonly listEvidenceCitationsEffect: (
    input: ListEvidenceCitationRecordsInput
  ) => Effect.Effect<EvidenceCitationRecord[], EvidenceRepositoryError>
  readonly listEvidenceClaimsEffect: (
    input: ListEvidenceClaimRecordsInput
  ) => Effect.Effect<EvidenceClaimRecord[], EvidenceRepositoryError>
  readonly updateEvidenceClaimSupportStatusEffect: (
    input: UpdateEvidenceClaimSupportStatusRecordInput
  ) => Effect.Effect<EvidenceClaimRecord | null, EvidenceRepositoryError>
}
