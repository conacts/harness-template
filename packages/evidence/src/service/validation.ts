import { Effect } from "effect"

import { EvidenceInputError, EvidenceNotFoundError, EvidenceRepositoryError } from "../errors.js"
import { evidenceCitationRelations, evidenceClaimSupportStatuses } from "../evidence.js"
import type { EvidenceCitationRelation, EvidenceClaimSupportStatus } from "../evidence.js"
import type {
  CreateEvidenceCitationRecordInput,
  CreateEvidenceClaimRecordInput,
  EvidenceClaimRecord,
  EvidenceRepository,
  GetEvidenceClaimRecordInput,
  UpdateEvidenceClaimSupportStatusRecordInput,
} from "../repository/index.js"
import type {
  AttachEvidenceCitationInput,
  CreateEvidenceClaimInput,
  EvidenceAiGenerationReader,
  EvidenceSourceResourceInput,
  UpdateEvidenceClaimSupportStatusInput,
} from "./types.js"

export const defaultClaimListLimit = 100
export const maxClaimListLimit = 500
export const defaultCitationListLimit = 100
export const maxCitationListLimit = 1000

export const normalizeCreateClaimInputEffect = Effect.fn(
  "evidence.service.normalizeCreateClaimInput"
)(function* (args: {
  readonly createClaimId: () => string
  readonly input: CreateEvidenceClaimInput
  readonly now: () => Date
}) {
  const sourceResource = args.input.sourceResource
    ? yield* normalizeSourceResourceEffect(args.input.sourceResource)
    : null
  const createdAt = yield* normalizeDateEffect("createdAt", args.now())

  return {
    aiGenerationId: yield* normalizeOptionalTextEffect("aiGenerationId", args.input.aiGenerationId),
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
    organizationId: yield* normalizeRequiredTextEffect("organizationId", args.input.organizationId),
    sourceResourceId: sourceResource?.id ?? null,
    sourceResourceType: sourceResource?.type ?? null,
    supportStatus:
      args.input.supportStatus === undefined
        ? "unassessed"
        : yield* normalizeSupportStatusEffect(args.input.supportStatus),
    updatedAt: createdAt,
    workspaceId: yield* normalizeOptionalTextEffect("workspaceId", args.input.workspaceId),
  } satisfies CreateEvidenceClaimRecordInput
})

export const normalizeAttachCitationInputEffect = Effect.fn(
  "evidence.service.normalizeAttachCitation"
)(function* (args: {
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
    aiGenerationId: yield* normalizeOptionalTextEffect("aiGenerationId", args.input.aiGenerationId),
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
})

export const normalizeUpdateSupportStatusInputEffect = Effect.fn(
  "evidence.service.normalizeUpdateSupportStatus"
)(function* (args: {
  readonly input: UpdateEvidenceClaimSupportStatusInput
  readonly now: () => Date
}) {
  const normalized = {
    supportStatus: yield* normalizeSupportStatusEffect(args.input.supportStatus),
    updatedAt: yield* normalizeDateEffect("updatedAt", args.now()),
  } satisfies UpdateEvidenceClaimSupportStatusRecordInput["values"]

  if (args.input.confidenceScore !== undefined) {
    return {
      ...normalized,
      confidenceScore: yield* normalizeConfidenceScoreEffect(
        "confidenceScore",
        args.input.confidenceScore
      ),
    } satisfies UpdateEvidenceClaimSupportStatusRecordInput["values"]
  }

  return normalized
})

export const getEvidenceClaimRecordEffect = Effect.fn("evidence.service.getClaimRecord")(function* (
  repository: EvidenceRepository,
  input: GetEvidenceClaimRecordInput
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const evidenceClaimId = yield* normalizeRequiredTextEffect(
    "evidenceClaimId",
    input.evidenceClaimId
  )
  const workspaceId = yield* normalizeOptionalTextEffect("workspaceId", input.workspaceId)
  const claim = yield* repository.getEvidenceClaimEffect({
    evidenceClaimId,
    organizationId,
    workspaceId: workspaceId ?? undefined,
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

export const requireWorkspaceOwnedByOrganizationEffect = Effect.fn(
  "evidence.service.requireWorkspaceOwnedByOrganization"
)(function* (
  repository: EvidenceRepository,
  input: {
    readonly organizationId: string
    readonly workspaceId: string | null
  }
) {
  if (input.workspaceId === null || input.workspaceId.length === 0) {
    return
  }

  const belongsToOrganization = yield* repository.evidenceWorkspaceBelongsToOrganizationEffect({
    id: input.workspaceId,
    organizationId: input.organizationId,
  })

  if (belongsToOrganization) {
    return
  }

  return yield* Effect.fail(
    new EvidenceInputError({
      field: "workspaceId",
      message:
        "Evidence workspaceId must reference a workspace owned by the evidence organization.",
    })
  )
})

export const requireExpectedWorkspaceEffect = Effect.fn(
  "evidence.service.requireExpectedWorkspace"
)(function* (input: {
  readonly actualWorkspaceId: string | null
  readonly expectedWorkspaceId: string | null | undefined
  readonly resourceId: string
  readonly resourceType: "evidence_citation" | "evidence_claim"
}) {
  if (
    input.expectedWorkspaceId === undefined ||
    input.actualWorkspaceId === input.expectedWorkspaceId
  ) {
    return
  }

  return yield* Effect.fail(
    new EvidenceNotFoundError({
      resourceId: input.resourceId,
      resourceType: input.resourceType,
    })
  )
})

export const requireAiGenerationOwnedByScopeEffect = Effect.fn(
  "evidence.service.requireAiGenerationOwnedByScope"
)(function* (
  generationReader: EvidenceAiGenerationReader,
  input: {
    readonly aiGenerationId: string | null
    readonly organizationId: string
    readonly workspaceId: string | null
  }
) {
  if (input.aiGenerationId === null || input.aiGenerationId.length === 0) {
    return
  }

  yield* generationReader
    .validateGenerationScopeEffect({
      generationId: input.aiGenerationId,
      organizationId: input.organizationId,
      workspaceId: input.workspaceId,
    })
    .pipe(
      Effect.mapError((error) => {
        if (error._tag === "AiGenerationNotFoundError") {
          return new EvidenceInputError({
            field: "aiGenerationId",
            message:
              "Evidence aiGenerationId must reference an AI generation in the evidence organization and workspace scope.",
          })
        }

        return new EvidenceRepositoryError({
          cause: error,
          operation: "validateAiGenerationScope",
        })
      })
    )
})

export const normalizeSourceResourceEffect = Effect.fn("evidence.service.normalizeSourceResource")(
  function* (input: EvidenceSourceResourceInput) {
    return {
      id: yield* normalizeRequiredTextEffect("sourceResource.id", input.id),
      type: yield* normalizeRequiredTextEffect("sourceResource.type", input.type),
    } satisfies EvidenceSourceResourceInput
  }
)

export const normalizeSupportStatusEffect = Effect.fn("evidence.service.normalizeSupportStatus")(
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

export const normalizeRequiredTextEffect = Effect.fn("evidence.service.normalizeRequiredText")(
  function* (field: string, value: string) {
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
  }
)

export const normalizeOptionalTextEffect = Effect.fn("evidence.service.normalizeOptionalText")(
  function* (field: string, value: string | null | undefined) {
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
  }
)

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

export const normalizeLimitEffect = Effect.fn("evidence.service.normalizeLimit")(function* (args: {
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
