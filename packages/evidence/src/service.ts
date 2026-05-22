import { Effect } from "effect"

import { createAuditService, type AuditService } from "@repo/audit"

import type { EvidenceAuditContext } from "./audit/index.js"
import {
  recordEvidenceCitationAttachedAuditEffect,
  recordEvidenceClaimCreatedAuditEffect,
  recordEvidenceSupportStatusUpdatedAuditEffect,
} from "./audit/index.js"
import {
  EvidenceInputError,
  EvidenceNotFoundError,
  EvidenceRepositoryError,
  type EvidenceServiceError,
} from "./errors.js"
import {
  evidenceCitationRelations,
  evidenceClaimSupportStatuses,
  type EvidenceCitationRelation,
  type EvidenceClaimSupportStatus,
} from "./evidence.js"
import type {
  CreateEvidenceCitationRecordInput,
  CreateEvidenceClaimRecordInput,
  EvidenceCitationRecord,
  EvidenceClaimRecord,
  EvidenceRepository,
} from "./repository.js"
import { createDefaultEvidenceRepositoryEffect } from "./repository.js"

export type EvidenceHealth = {
  readonly ok: true
  readonly packageName: string
}

export type EvidenceSourceResourceInput = {
  readonly id: string
  readonly type: string
}

export type CreateEvidenceClaimInput = {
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
  readonly evidenceClaimId: string
  readonly organizationId: string
}

export type ListEvidenceClaimsInput = {
  readonly limit?: number
  readonly organizationId: string
  readonly sourceResource?: EvidenceSourceResourceInput | null
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly workspaceId?: string | null
}

export type AttachEvidenceCitationInput = {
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
  readonly evidenceClaimId: string
  readonly limit?: number
  readonly organizationId: string
}

export type UpdateEvidenceClaimSupportStatusInput = {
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

export type CreateEvidenceServiceOptions = {
  readonly audit?: AuditService
  readonly createCitationId?: () => string
  readonly createClaimId?: () => string
  readonly getRepository?: () => EvidenceRepository | Promise<EvidenceRepository>
  readonly now?: () => Date
  readonly packageName?: string
}

const defaultClaimListLimit = 100
const maxClaimListLimit = 500
const defaultCitationListLimit = 100
const maxCitationListLimit = 1000

export function createEvidenceService(options: CreateEvidenceServiceOptions = {}): EvidenceService {
  const auditService = options.audit ?? createAuditService()
  const createCitationIdValue = options.createCitationId ?? createEvidenceCitationId
  const createClaimIdValue = options.createClaimId ?? createEvidenceClaimId
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const packageName = options.packageName ?? "@repo/evidence"
  const resolveRepositoryEffect = Effect.fn("evidence.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultEvidenceRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "resolveEvidenceRepository",
        }),
    })
  })
  const checkHealthEffect = Effect.fn("evidence.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies EvidenceHealth)
  )
  const createClaimEffect = Effect.fn("evidence.service.createClaim")(function* (
    input: CreateEvidenceClaimInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const recordInput = yield* normalizeCreateClaimInputEffect({
      createClaimId: createClaimIdValue,
      input,
      now,
    })
    const claim = yield* repository.createEvidenceClaimEffect(recordInput)

    yield* recordEvidenceClaimCreatedAuditEffect(auditService, {
      actor: input.actor,
      claim,
      context: input.context,
    })

    return claim
  })
  const getClaimEffect = Effect.fn("evidence.service.getClaim")(function* (
    input: GetEvidenceClaimInput
  ) {
    const repository = yield* resolveRepositoryEffect()

    return yield* getEvidenceClaimRecordEffect(repository, input)
  })
  const listClaimsEffect = Effect.fn("evidence.service.listClaims")(function* (
    input: ListEvidenceClaimsInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const workspaceId = yield* normalizeOptionalTextEffect("workspaceId", input.workspaceId)
    const sourceResource = input.sourceResource
      ? yield* normalizeSourceResourceEffect(input.sourceResource)
      : null
    const supportStatus =
      input.supportStatus === undefined
        ? undefined
        : yield* normalizeSupportStatusEffect(input.supportStatus)
    const limit = yield* normalizeLimitEffect({
      defaultLimit: defaultClaimListLimit,
      field: "limit",
      maxLimit: maxClaimListLimit,
      value: input.limit,
    })

    return yield* repository.listEvidenceClaimsEffect({
      limit,
      organizationId,
      sourceResourceId: sourceResource?.id,
      sourceResourceType: sourceResource?.type,
      supportStatus,
      workspaceId: workspaceId ?? undefined,
    })
  })
  const attachCitationEffect = Effect.fn("evidence.service.attachCitation")(function* (
    input: AttachEvidenceCitationInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const claim = yield* getEvidenceClaimRecordEffect(repository, {
      evidenceClaimId: input.evidenceClaimId,
      organizationId: input.organizationId,
    })
    const recordInput = yield* normalizeAttachCitationInputEffect({
      claim,
      createCitationId: createCitationIdValue,
      input,
      now,
    })
    const source = yield* repository.getEvidenceCitationSourceEffect({
      documentChunkId: recordInput.documentChunkId,
      documentId: recordInput.documentId,
      documentSourceSpanId: recordInput.documentSourceSpanId,
      documentVersionId: recordInput.documentVersionId,
      organizationId: recordInput.organizationId,
    })

    if (!source) {
      return yield* Effect.fail(
        new EvidenceNotFoundError({
          resourceId: recordInput.documentSourceSpanId ?? recordInput.documentChunkId,
          resourceType: "evidence_citation_source",
        })
      )
    }

    const citation = yield* repository.createEvidenceCitationEffect(recordInput)

    yield* recordEvidenceCitationAttachedAuditEffect(auditService, {
      actor: input.actor,
      citation,
      claim,
      context: input.context,
    })

    return citation
  })
  const listCitationsEffect = Effect.fn("evidence.service.listCitations")(function* (
    input: ListEvidenceCitationsInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const claim = yield* getEvidenceClaimRecordEffect(repository, {
      evidenceClaimId: input.evidenceClaimId,
      organizationId: input.organizationId,
    })
    const limit = yield* normalizeLimitEffect({
      defaultLimit: defaultCitationListLimit,
      field: "limit",
      maxLimit: maxCitationListLimit,
      value: input.limit,
    })

    return yield* repository.listEvidenceCitationsEffect({
      evidenceClaimId: claim.id,
      limit,
      organizationId: claim.organizationId,
    })
  })
  const updateClaimSupportStatusEffect = Effect.fn("evidence.service.updateSupportStatus")(
    function* (input: UpdateEvidenceClaimSupportStatusInput) {
      const repository = yield* resolveRepositoryEffect()
      const claim = yield* getEvidenceClaimRecordEffect(repository, {
        evidenceClaimId: input.evidenceClaimId,
        organizationId: input.organizationId,
      })
      const normalized = yield* normalizeUpdateSupportStatusInputEffect({
        input,
        now,
      })
      const updated = yield* repository.updateEvidenceClaimSupportStatusEffect({
        evidenceClaimId: claim.id,
        organizationId: claim.organizationId,
        values: normalized,
      })

      if (!updated) {
        return yield* Effect.fail(
          new EvidenceNotFoundError({
            resourceId: claim.id,
            resourceType: "evidence_claim",
          })
        )
      }

      yield* recordEvidenceSupportStatusUpdatedAuditEffect(auditService, {
        actor: input.actor,
        claim: updated,
        context: input.context,
        previousSupportStatus: claim.supportStatus,
      })

      return updated
    }
  )

  return {
    attachCitationEffect,
    checkHealthEffect,
    createClaimEffect,
    getClaimEffect,
    listCitationsEffect,
    listClaimsEffect,
    updateClaimSupportStatusEffect,
  }
}

export function createEvidenceClaimId(): string {
  return `eclaim_${crypto.randomUUID()}`
}

export function createEvidenceCitationId(): string {
  return `ecite_${crypto.randomUUID()}`
}

const normalizeCreateClaimInputEffect = Effect.fn("evidence.service.normalizeCreateClaimInput")(
  function* (args: {
    readonly createClaimId: () => string
    readonly input: CreateEvidenceClaimInput
    readonly now: () => Date
  }) {
    const sourceResource = args.input.sourceResource
      ? yield* normalizeSourceResourceEffect(args.input.sourceResource)
      : null
    const createdAt = yield* normalizeDateEffect("createdAt", args.now())

    return {
      aiGenerationId: yield* normalizeOptionalTextEffect(
        "aiGenerationId",
        args.input.aiGenerationId
      ),
      claimKey: yield* normalizeOptionalTextEffect("claimKey", args.input.claimKey),
      claimText: yield* normalizeRequiredTextEffect("claimText", args.input.claimText),
      confidenceScore: yield* normalizeConfidenceScoreEffect(
        "confidenceScore",
        args.input.confidenceScore
      ),
      createdAt,
      createdByUserId: yield* normalizeOptionalTextEffect(
        "createdByUserId",
        args.input.createdByUserId
      ),
      id: yield* normalizeRequiredTextEffect("id", args.createClaimId()),
      organizationId: yield* normalizeRequiredTextEffect(
        "organizationId",
        args.input.organizationId
      ),
      sourceResourceId: sourceResource?.id ?? null,
      sourceResourceType: sourceResource?.type ?? null,
      supportStatus:
        args.input.supportStatus === undefined
          ? "unassessed"
          : yield* normalizeSupportStatusEffect(args.input.supportStatus),
      updatedAt: createdAt,
      workspaceId: yield* normalizeOptionalTextEffect("workspaceId", args.input.workspaceId),
    } satisfies CreateEvidenceClaimRecordInput
  }
)

const normalizeAttachCitationInputEffect = Effect.fn("evidence.service.normalizeAttachCitation")(
  function* (args: {
    readonly claim: EvidenceClaimRecord
    readonly createCitationId: () => string
    readonly input: AttachEvidenceCitationInput
    readonly now: () => Date
  }) {
    const quoteText = yield* normalizeOptionalTextEffect("quoteText", args.input.quoteText)
    const quoteHash = yield* normalizeOptionalTextEffect("quoteHash", args.input.quoteHash)

    if (quoteText !== null && quoteHash === null) {
      return yield* Effect.fail(
        new EvidenceInputError({
          field: "quoteHash",
          message: "Evidence quoteHash is required when quoteText is provided.",
        })
      )
    }

    return {
      aiGenerationId: yield* normalizeOptionalTextEffect(
        "aiGenerationId",
        args.input.aiGenerationId
      ),
      createdAt: yield* normalizeDateEffect("createdAt", args.now()),
      documentChunkId: yield* normalizeRequiredTextEffect(
        "documentChunkId",
        args.input.documentChunkId
      ),
      documentId: yield* normalizeRequiredTextEffect("documentId", args.input.documentId),
      documentSourceSpanId: yield* normalizeOptionalTextEffect(
        "documentSourceSpanId",
        args.input.documentSourceSpanId
      ),
      documentVersionId: yield* normalizeRequiredTextEffect(
        "documentVersionId",
        args.input.documentVersionId
      ),
      evidenceClaimId: args.claim.id,
      id: yield* normalizeRequiredTextEffect("id", args.createCitationId()),
      organizationId: args.claim.organizationId,
      quoteHash,
      quoteText,
      relation: yield* normalizeCitationRelationEffect(args.input.relation),
      workspaceId: args.claim.workspaceId,
    } satisfies CreateEvidenceCitationRecordInput
  }
)

const normalizeUpdateSupportStatusInputEffect = Effect.fn(
  "evidence.service.normalizeUpdateSupportStatus"
)(function* (args: {
  readonly input: UpdateEvidenceClaimSupportStatusInput
  readonly now: () => Date
}) {
  return {
    confidenceScore: yield* normalizeConfidenceScoreEffect(
      "confidenceScore",
      args.input.confidenceScore
    ),
    supportStatus: yield* normalizeSupportStatusEffect(args.input.supportStatus),
    updatedAt: yield* normalizeDateEffect("updatedAt", args.now()),
  }
})

const getEvidenceClaimRecordEffect = Effect.fn("evidence.service.getClaimRecord")(function* (
  repository: EvidenceRepository,
  input: GetEvidenceClaimInput
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const evidenceClaimId = yield* normalizeRequiredTextEffect(
    "evidenceClaimId",
    input.evidenceClaimId
  )
  const claim = yield* repository.getEvidenceClaimEffect({
    evidenceClaimId,
    organizationId,
  })

  if (!claim) {
    return yield* Effect.fail(
      new EvidenceNotFoundError({
        resourceId: evidenceClaimId,
        resourceType: "evidence_claim",
      })
    )
  }

  return claim
})

const normalizeSourceResourceEffect = Effect.fn("evidence.service.normalizeSourceResource")(
  function* (input: EvidenceSourceResourceInput) {
    return {
      id: yield* normalizeRequiredTextEffect("sourceResource.id", input.id),
      type: yield* normalizeRequiredTextEffect("sourceResource.type", input.type),
    } satisfies EvidenceSourceResourceInput
  }
)

const normalizeSupportStatusEffect = Effect.fn("evidence.service.normalizeSupportStatus")(
  function* (value: EvidenceClaimSupportStatus) {
    if (!evidenceClaimSupportStatuses.includes(value)) {
      return yield* Effect.fail(
        new EvidenceInputError({
          field: "supportStatus",
          message: "Evidence supportStatus is invalid.",
        })
      )
    }

    return value
  }
)

const normalizeCitationRelationEffect = Effect.fn("evidence.service.normalizeCitationRelation")(
  function* (value: EvidenceCitationRelation) {
    if (!evidenceCitationRelations.includes(value)) {
      return yield* Effect.fail(
        new EvidenceInputError({
          field: "relation",
          message: "Evidence relation is invalid.",
        })
      )
    }

    return value
  }
)

const normalizeConfidenceScoreEffect = Effect.fn("evidence.service.normalizeConfidenceScore")(
  function* (field: string, value: number | null | undefined) {
    if (value === null || value === undefined) {
      return null
    }

    if (!Number.isInteger(value) || value < 0 || value > 100) {
      return yield* Effect.fail(
        new EvidenceInputError({
          field,
          message: `Evidence ${field} must be an integer between 0 and 100.`,
        })
      )
    }

    return value
  }
)

const normalizeRequiredTextEffect = Effect.fn("evidence.service.normalizeRequiredText")(function* (
  field: string,
  value: string
) {
  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new EvidenceInputError({
        field,
        message: `Evidence ${field} must be a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeOptionalTextEffect = Effect.fn("evidence.service.normalizeOptionalText")(function* (
  field: string,
  value: string | null | undefined
) {
  if (value === null || value === undefined) {
    return null
  }

  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new EvidenceInputError({
        field,
        message: `Evidence ${field} must be omitted or a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeDateEffect = Effect.fn("evidence.service.normalizeDate")(function* (
  field: string,
  value: Date
) {
  if (!Number.isFinite(value.getTime())) {
    return yield* Effect.fail(
      new EvidenceInputError({
        field,
        message: `Evidence ${field} must be a valid Date.`,
      })
    )
  }

  return value
})

const normalizeLimitEffect = Effect.fn("evidence.service.normalizeLimit")(function* (args: {
  readonly defaultLimit: number
  readonly field: string
  readonly maxLimit: number
  readonly value?: number
}) {
  const value = args.value ?? args.defaultLimit

  if (!Number.isInteger(value) || value <= 0 || value > args.maxLimit) {
    return yield* Effect.fail(
      new EvidenceInputError({
        field: args.field,
        message: `Evidence ${args.field} must be an integer between 1 and ${args.maxLimit}.`,
      })
    )
  }

  return value
})
