import type { AuditService } from "@repo/audit"
import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"
import type { Effect } from "effect"

import type { EvidenceAuditContext } from "../audit/index.js"
import type { EvidenceServiceError } from "../errors.js"
import type { EvidenceCitationRelation, EvidenceClaimSupportStatus } from "../evidence.js"
import type {
  EvidenceCitationRecord,
  EvidenceClaimRecord,
  EvidenceRepository,
} from "../repository/index.js"
import type { RunEvidenceLifecycleTransactionEffect } from "./transactions/types.js"

export type { RunEvidenceLifecycleTransactionEffect } from "./transactions/types.js"

export type EvidenceHealth = {
  readonly ok: true
  readonly packageName: string
}

export type EvidenceSourceResourceInput = {
  readonly id: string
  readonly type: string
}

export type EvidenceAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type EvidenceAiGenerationReader = {
  readonly validateGenerationScopeEffect: (input: {
    readonly generationId: string
    readonly organizationId: string
    readonly workspaceId: string | null
  }) => Effect.Effect<void, { readonly _tag: string }>
}

export type EvidenceClaimBundle = {
  readonly citationCount: number
  readonly citations: readonly EvidenceCitationRecord[]
  readonly claim: EvidenceClaimRecord
  readonly sourceResource: EvidenceSourceResourceInput | null
  readonly supportStatus: EvidenceClaimSupportStatus
}

export type EvidenceClaimLinkTarget = {
  readonly id: string
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type GetEvidenceClaimLinkTargetInput = {
  readonly evidenceClaimId: string
  readonly organizationId: string
}

export type CreateEvidenceClaimInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly aiGenerationId?: string | null
  readonly claimKey?: string | null
  readonly claimText: string
  readonly confidenceScore?: number | null
  readonly createdByUserId?: string | null
  readonly organizationId: string
  readonly sourceResource?: EvidenceSourceResourceInput | null
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly workspaceId?: string | null
} & EvidenceAuditContext

export type GetEvidenceClaimInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly evidenceClaimId: string
  readonly expectedWorkspaceId?: string | null
  readonly organizationId: string
}

export type ListEvidenceClaimsInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly limit?: number
  readonly organizationId: string
  readonly sourceResource?: EvidenceSourceResourceInput | null
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly workspaceId?: string | null
}

export type AttachEvidenceCitationInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly aiGenerationId?: string | null
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly documentVersionId: string
  readonly evidenceClaimId: string
  readonly organizationId: string
  readonly quoteHash?: string | null
  readonly quoteText?: string | null
  readonly relation: EvidenceCitationRelation
} & EvidenceAuditContext

export type ListEvidenceCitationsInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly evidenceClaimId: string
  readonly limit?: number
  readonly organizationId: string
}

export type GetEvidenceCitationInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly evidenceCitationId: string
  readonly expectedWorkspaceId?: string | null
  readonly organizationId: string
}

export type UpdateEvidenceClaimSupportStatusInput = {
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly confidenceScore?: number | null
  readonly evidenceClaimId: string
  readonly organizationId: string
  readonly supportStatus: EvidenceClaimSupportStatus
} & EvidenceAuditContext

export type EvidenceServiceEffect<T> = Effect.Effect<T, EvidenceServiceError>

export type EvidenceService = {
  readonly attachCitationEffect: (
    input: AttachEvidenceCitationInput
  ) => EvidenceServiceEffect<EvidenceCitationRecord>
  readonly checkHealthEffect: () => EvidenceServiceEffect<EvidenceHealth>
  readonly createClaimEffect: (
    input: CreateEvidenceClaimInput
  ) => EvidenceServiceEffect<EvidenceClaimRecord>
  readonly getClaimEffect: (
    input: GetEvidenceClaimInput
  ) => EvidenceServiceEffect<EvidenceClaimRecord>
  readonly getClaimLinkTargetEffect: (
    input: GetEvidenceClaimLinkTargetInput
  ) => EvidenceServiceEffect<EvidenceClaimLinkTarget | null>
  readonly getClaimBundleEffect: (
    input: GetEvidenceClaimInput
  ) => EvidenceServiceEffect<EvidenceClaimBundle>
  readonly getCitationEffect: (
    input: GetEvidenceCitationInput
  ) => EvidenceServiceEffect<EvidenceCitationRecord>
  readonly listCitationsEffect: (
    input: ListEvidenceCitationsInput
  ) => EvidenceServiceEffect<EvidenceCitationRecord[]>
  readonly listClaimsEffect: (
    input: ListEvidenceClaimsInput
  ) => EvidenceServiceEffect<EvidenceClaimRecord[]>
  readonly updateClaimSupportStatusEffect: (
    input: UpdateEvidenceClaimSupportStatusInput
  ) => EvidenceServiceEffect<EvidenceClaimRecord>
}

export type EvidencePersistenceMode = "custom-transaction" | "database" | "direct"

export type EvidenceRepositoryResolver = () => EvidenceRepository | Promise<EvidenceRepository>

type CreateEvidenceServiceCommonOptions = {
  readonly createCitationId?: () => string
  readonly createClaimId?: () => string
  readonly generationReader?: EvidenceAiGenerationReader
  readonly now?: () => Date
  readonly packageName?: string
}

type CreateDatabaseEvidenceServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectEvidenceServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: EvidenceRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionEvidenceServiceOptions = {
  readonly audit?: never
  readonly getRepository: EvidenceRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect
}

export type CreateEvidenceServiceOptions = CreateEvidenceServiceCommonOptions &
  (
    | CreateCustomTransactionEvidenceServiceOptions
    | CreateDatabaseEvidenceServiceOptions
    | CreateDirectEvidenceServiceOptions
  )
