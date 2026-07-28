import type { AuditActor } from "@repo/audit"
import { createAiGenerationReader } from "@repo/ai"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import {
  createEvidenceService,
  type EvidenceCitationRecord,
  type EvidenceAccessAuthorizationInput,
  type EvidenceClaimBundle,
  type EvidenceClaimRecord,
  type EvidenceService,
} from "@repo/evidence"
import { Effect } from "effect"

import { EvidenceOrganizationForbiddenError, type EvidenceApiServiceError } from "./errors.js"
import type {
  AttachEvidenceCitationRequest,
  CreateEvidenceClaimRequest,
  EvidenceCitationListQuery,
  EvidenceCitationListResponse,
  EvidenceCitationResponse,
  EvidenceClaimBundleResponse,
  EvidenceClaimListQuery,
  EvidenceClaimListResponse,
  EvidenceClaimResponse,
  EvidenceOrganizationQuery,
  UpdateEvidenceSupportStatusRequest,
} from "./schemas.js"

export type EvidenceApiServiceEffect<T> = Effect.Effect<T, EvidenceApiServiceError>

export type EvidenceApiService = {
  readonly attachCitationEffect: (
    actor: ApiActorContext,
    input: {
      readonly evidenceClaimId: string
      readonly values: AttachEvidenceCitationRequest
    }
  ) => EvidenceApiServiceEffect<EvidenceCitationResponse>
  readonly createClaimEffect: (
    actor: ApiActorContext,
    input: CreateEvidenceClaimRequest
  ) => EvidenceApiServiceEffect<EvidenceClaimResponse>
  readonly getClaimEffect: (
    actor: ApiActorContext,
    input: {
      readonly evidenceClaimId: string
      readonly query: EvidenceOrganizationQuery
    }
  ) => EvidenceApiServiceEffect<EvidenceClaimResponse>
  readonly getClaimBundleEffect: (
    actor: ApiActorContext,
    input: {
      readonly evidenceClaimId: string
      readonly query: EvidenceOrganizationQuery
    }
  ) => EvidenceApiServiceEffect<EvidenceClaimBundleResponse>
  readonly listCitationsEffect: (
    actor: ApiActorContext,
    input: {
      readonly evidenceClaimId: string
      readonly query: EvidenceCitationListQuery
    }
  ) => EvidenceApiServiceEffect<EvidenceCitationListResponse>
  readonly listClaimsEffect: (
    actor: ApiActorContext,
    query: EvidenceClaimListQuery
  ) => EvidenceApiServiceEffect<EvidenceClaimListResponse>
  readonly updateSupportStatusEffect: (
    actor: ApiActorContext,
    input: {
      readonly evidenceClaimId: string
      readonly values: UpdateEvidenceSupportStatusRequest
    }
  ) => EvidenceApiServiceEffect<EvidenceClaimResponse>
}

export type CreateEvidenceApiServiceOptions = {
  readonly evidence?: EvidenceService
}

export function createEvidenceApiService(
  options: CreateEvidenceApiServiceOptions = {}
): EvidenceApiService {
  const evidence =
    options.evidence ??
    createEvidenceService({
      generationReader: createAiGenerationReader(),
    })

  return {
    attachCitationEffect: (actor, input) => attachCitationEffect(evidence, actor, input),
    createClaimEffect: (actor, input) => createClaimEffect(evidence, actor, input),
    getClaimBundleEffect: (actor, input) => getClaimBundleEffect(evidence, actor, input),
    getClaimEffect: (actor, input) => getClaimEffect(evidence, actor, input),
    listCitationsEffect: (actor, input) => listCitationsEffect(evidence, actor, input),
    listClaimsEffect: (actor, query) => listClaimsEffect(evidence, actor, query),
    updateSupportStatusEffect: (actor, input) => updateSupportStatusEffect(evidence, actor, input),
  }
}

const createClaimEffect = Effect.fn("api.evidence.service.createClaim")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  input: CreateEvidenceClaimRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)

  const claim = yield* evidence.createClaimEffect({
    actor: createAuditActor(actor),
    authorization: createAccessAuthorization(actor),
    aiGenerationId: input.aiGenerationId,
    claimKey: input.claimKey,
    claimText: input.claimText,
    confidenceScore: input.confidenceScore,
    organizationId: input.organizationId,
    sourceResource: input.sourceResource,
    supportStatus: input.supportStatus,
    workspaceId: input.workspaceId,
  })

  return serializeEvidenceClaim(claim)
})

const listClaimsEffect = Effect.fn("api.evidence.service.listClaims")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  query: EvidenceClaimListQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const claims = yield* evidence.listClaimsEffect({
    authorization: createAccessAuthorization(actor),
    limit: query.limit,
    organizationId: query.organizationId,
    sourceResource:
      query.sourceResourceId !== undefined &&
      query.sourceResourceId.length > 0 &&
      query.sourceResourceType !== undefined &&
      query.sourceResourceType.length > 0
        ? {
            id: query.sourceResourceId,
            type: query.sourceResourceType,
          }
        : null,
    supportStatus: query.supportStatus,
    workspaceId: query.workspaceId,
  })

  return {
    claims: claims.map(serializeEvidenceClaim),
    total: claims.length,
  } satisfies EvidenceClaimListResponse
})

const getClaimEffect = Effect.fn("api.evidence.service.getClaim")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  input: {
    readonly evidenceClaimId: string
    readonly query: EvidenceOrganizationQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const claim = yield* evidence.getClaimEffect({
    authorization: createAccessAuthorization(actor),
    evidenceClaimId: input.evidenceClaimId,
    organizationId: input.query.organizationId,
  })

  return serializeEvidenceClaim(claim)
})

const getClaimBundleEffect = Effect.fn("api.evidence.service.getClaimBundle")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  input: {
    readonly evidenceClaimId: string
    readonly query: EvidenceOrganizationQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const bundle = yield* evidence.getClaimBundleEffect({
    authorization: createAccessAuthorization(actor),
    evidenceClaimId: input.evidenceClaimId,
    organizationId: input.query.organizationId,
  })

  return serializeEvidenceClaimBundle(bundle)
})

const attachCitationEffect = Effect.fn("api.evidence.service.attachCitation")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  input: {
    readonly evidenceClaimId: string
    readonly values: AttachEvidenceCitationRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const citation = yield* evidence.attachCitationEffect({
    actor: createAuditActor(actor),
    authorization: createAccessAuthorization(actor),
    aiGenerationId: input.values.aiGenerationId,
    documentChunkId: input.values.source.documentChunkId,
    documentId: input.values.source.documentId,
    documentSourceSpanId: input.values.source.documentSourceSpanId,
    documentVersionId: input.values.source.documentVersionId,
    evidenceClaimId: input.evidenceClaimId,
    organizationId: input.values.organizationId,
    quoteHash: input.values.quoteHash,
    quoteText: input.values.quoteText,
    relation: input.values.relation,
  })

  return serializeEvidenceCitation(citation)
})

const listCitationsEffect = Effect.fn("api.evidence.service.listCitations")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  input: {
    readonly evidenceClaimId: string
    readonly query: EvidenceCitationListQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const citations = yield* evidence.listCitationsEffect({
    authorization: createAccessAuthorization(actor),
    evidenceClaimId: input.evidenceClaimId,
    limit: input.query.limit,
    organizationId: input.query.organizationId,
  })

  return {
    citations: citations.map(serializeEvidenceCitation),
    total: citations.length,
  } satisfies EvidenceCitationListResponse
})

const updateSupportStatusEffect = Effect.fn("api.evidence.service.updateSupportStatus")(function* (
  evidence: EvidenceService,
  actor: ApiActorContext,
  input: {
    readonly evidenceClaimId: string
    readonly values: UpdateEvidenceSupportStatusRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const claim = yield* evidence.updateClaimSupportStatusEffect({
    actor: createAuditActor(actor),
    authorization: createAccessAuthorization(actor),
    confidenceScore: input.values.confidenceScore,
    evidenceClaimId: input.evidenceClaimId,
    organizationId: input.values.organizationId,
    supportStatus: input.values.supportStatus,
  })

  return serializeEvidenceClaim(claim)
})

const assertOrganizationAccessEffect = Effect.fn("api.evidence.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new EvidenceOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createAccessAuthorization(actor: ApiActorContext): EvidenceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: createAccessPermissionGrants(actor.permissions),
  }
}

function createAccessPermissionGrants(
  permissions: ApiPermissionSet
): EvidenceAccessAuthorizationInput["permissionGrants"] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function serializeEvidenceClaim(claim: EvidenceClaimRecord): EvidenceClaimResponse {
  return {
    aiGenerationId: claim.aiGenerationId,
    claimKey: claim.claimKey,
    claimText: claim.claimText,
    confidenceScore: claim.confidenceScore,
    createdAt: claim.createdAt.toISOString(),
    createdByUserId: claim.createdByUserId,
    id: claim.id,
    organizationId: claim.organizationId,
    sourceResource:
      claim.sourceResourceId !== null &&
      claim.sourceResourceId.length > 0 &&
      claim.sourceResourceType !== null &&
      claim.sourceResourceType.length > 0
        ? {
            id: claim.sourceResourceId,
            type: claim.sourceResourceType,
          }
        : null,
    supportStatus: claim.supportStatus,
    updatedAt: claim.updatedAt.toISOString(),
    workspaceId: claim.workspaceId,
  }
}

function serializeEvidenceClaimBundle(bundle: EvidenceClaimBundle): EvidenceClaimBundleResponse {
  return {
    citationCount: bundle.citationCount,
    citations: bundle.citations.map(serializeEvidenceCitation),
    claim: serializeEvidenceClaim(bundle.claim),
    sourceResource: bundle.sourceResource,
    supportStatus: bundle.supportStatus,
  }
}

function serializeEvidenceCitation(citation: EvidenceCitationRecord): EvidenceCitationResponse {
  return {
    aiGenerationId: citation.aiGenerationId,
    createdAt: citation.createdAt.toISOString(),
    evidenceClaimId: citation.evidenceClaimId,
    id: citation.id,
    organizationId: citation.organizationId,
    quoteHash: citation.quoteHash,
    quoteText: citation.quoteText,
    relation: citation.relation,
    source: {
      documentChunkId: citation.documentChunkId,
      documentId: citation.documentId,
      documentSourceSpanId: citation.documentSourceSpanId,
      documentVersionId: citation.documentVersionId,
    },
    workspaceId: citation.workspaceId,
  }
}
