import { Effect } from "effect"

import {
  recordEvidenceClaimCreatedAuditEffect,
  recordEvidenceSupportStatusUpdatedAuditEffect,
} from "../audit/index.js"
import { EvidenceClaimUnchangedError, EvidenceNotFoundError } from "../errors.js"
import type { EvidenceServiceDependencies } from "./dependencies.js"
import type {
  CreateEvidenceClaimInput,
  EvidenceClaimBundle,
  EvidenceService,
  GetEvidenceClaimInput,
  ListEvidenceClaimsInput,
  UpdateEvidenceClaimSupportStatusInput,
} from "./types.js"
import {
  evidenceClaimScopeAccessResource,
  requireCreateClaimAccessEffect,
  requireGetClaimAccessEffect,
  requireGetClaimBundleAccessEffect,
  requireListClaimsAccessEffect,
  requireUpdateClaimSupportStatusAccessEffect,
} from "./access.js"
import {
  defaultClaimListLimit,
  getEvidenceClaimRecordEffect,
  maxClaimListLimit,
  normalizeCreateClaimInputEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  requireAiGenerationOwnedByScopeEffect,
  requireWorkspaceOwnedByOrganizationEffect,
  normalizeSourceResourceEffect,
  normalizeSupportStatusEffect,
  normalizeUpdateSupportStatusInputEffect,
  normalizeRequiredTextEffect,
  requireExpectedWorkspaceEffect,
} from "./validation.js"

export function createEvidenceClaimOperations(
  dependencies: EvidenceServiceDependencies
): Pick<
  EvidenceService,
  | "createClaimEffect"
  | "getClaimBundleEffect"
  | "getClaimEffect"
  | "listClaimsEffect"
  | "updateClaimSupportStatusEffect"
> {
  const createClaimEffect = Effect.fn("evidence.service.createClaim")(function* (
    input: CreateEvidenceClaimInput
  ) {
    const recordInput = yield* normalizeCreateClaimInputEffect({
      createClaimId: dependencies.createClaimId,
      input,
      now: dependencies.now,
    })
    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()

    yield* requireCreateClaimAccessEffect({
      authorization: input.authorization,
      organizationId: recordInput.organizationId,
      repository: resolvedRepository,
      resource: evidenceClaimScopeAccessResource({
        organizationId: recordInput.organizationId,
        workspaceId: recordInput.workspaceId,
      }),
      workspaceId: recordInput.workspaceId ?? null,
    })

    yield* requireWorkspaceOwnedByOrganizationEffect(resolvedRepository, {
      organizationId: recordInput.organizationId,
      workspaceId: recordInput.workspaceId ?? null,
    })
    yield* requireAiGenerationOwnedByScopeEffect(dependencies.generationReader, {
      aiGenerationId: recordInput.aiGenerationId ?? null,
      organizationId: recordInput.organizationId,
      workspaceId: recordInput.workspaceId ?? null,
    })

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const claim = yield* repository.createEvidenceClaimEffect(recordInput)

        yield* recordEvidenceClaimCreatedAuditEffect(auditService, {
          actor: input.actor,
          claim,
          context: input.context,
        })

        return claim
      })
    )
  })

  const getClaimEffect = Effect.fn("evidence.service.getClaim")(function* (
    input: GetEvidenceClaimInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const expectedWorkspaceId =
      input.expectedWorkspaceId === undefined
        ? undefined
        : yield* normalizeOptionalTextEffect("expectedWorkspaceId", input.expectedWorkspaceId)

    const accessDecision = yield* requireGetClaimAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      resource: evidenceClaimScopeAccessResource({ organizationId }),
      workspaceId: null,
    })
    const effectiveWorkspaceId = accessDecision.workspaceId ?? expectedWorkspaceId ?? undefined

    const claim = yield* getEvidenceClaimRecordEffect(repository, {
      ...input,
      workspaceId: effectiveWorkspaceId,
    })

    yield* requireExpectedWorkspaceEffect({
      actualWorkspaceId: claim.workspaceId,
      expectedWorkspaceId,
      resourceId: claim.id,
      resourceType: "evidence_claim",
    })

    yield* requireGetClaimAccessEffect({
      authorization: input.authorization,
      organizationId: claim.organizationId,
      repository,
      resource: evidenceClaimScopeAccessResource({
        organizationId: claim.organizationId,
        workspaceId: claim.workspaceId,
      }),
      workspaceId: claim.workspaceId ?? null,
    })

    return claim
  })

  const getClaimBundleEffect = Effect.fn("evidence.service.getClaimBundle")(function* (
    input: GetEvidenceClaimInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const expectedWorkspaceId =
      input.expectedWorkspaceId === undefined
        ? undefined
        : yield* normalizeOptionalTextEffect("expectedWorkspaceId", input.expectedWorkspaceId)

    const accessDecision = yield* requireGetClaimBundleAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      resource: evidenceClaimScopeAccessResource({ organizationId }),
      workspaceId: null,
    })
    const effectiveWorkspaceId = accessDecision.workspaceId ?? expectedWorkspaceId ?? undefined

    const claim = yield* getEvidenceClaimRecordEffect(repository, {
      ...input,
      workspaceId: effectiveWorkspaceId,
    })

    yield* requireExpectedWorkspaceEffect({
      actualWorkspaceId: claim.workspaceId,
      expectedWorkspaceId,
      resourceId: claim.id,
      resourceType: "evidence_claim",
    })

    yield* requireGetClaimBundleAccessEffect({
      authorization: input.authorization,
      organizationId: claim.organizationId,
      repository,
      resource: evidenceClaimScopeAccessResource({
        organizationId: claim.organizationId,
        workspaceId: claim.workspaceId,
      }),
      workspaceId: claim.workspaceId ?? null,
    })

    const citations = yield* repository.listEvidenceCitationsEffect({
      evidenceClaimId: claim.id,
      organizationId: claim.organizationId,
    })

    return createEvidenceClaimBundle(claim, citations)
  })

  const listClaimsEffect = Effect.fn("evidence.service.listClaims")(function* (
    input: ListEvidenceClaimsInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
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

    const accessDecision = yield* requireListClaimsAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      resource: evidenceClaimScopeAccessResource({
        organizationId,
        workspaceId,
      }),
      workspaceId: workspaceId ?? null,
    })
    const effectiveWorkspaceId = accessDecision.workspaceId ?? workspaceId

    return yield* repository.listEvidenceClaimsEffect({
      limit,
      organizationId,
      sourceResourceId: sourceResource?.id,
      sourceResourceType: sourceResource?.type,
      supportStatus,
      workspaceId: effectiveWorkspaceId ?? undefined,
    })
  })

  const updateClaimSupportStatusEffect = Effect.fn("evidence.service.updateSupportStatus")(
    function* (input: UpdateEvidenceClaimSupportStatusInput) {
      const normalized = yield* normalizeUpdateSupportStatusInputEffect({
        input,
        now: dependencies.now,
      })

      return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          const organizationId = yield* normalizeRequiredTextEffect(
            "organizationId",
            input.organizationId
          )

          const accessDecision = yield* requireUpdateClaimSupportStatusAccessEffect({
            authorization: input.authorization,
            organizationId,
            repository,
            resource: evidenceClaimScopeAccessResource({ organizationId }),
            workspaceId: null,
          })
          const effectiveWorkspaceId = accessDecision.workspaceId ?? undefined

          const claim = yield* getEvidenceClaimRecordEffect(repository, {
            evidenceClaimId: input.evidenceClaimId,
            organizationId: input.organizationId,
            workspaceId: effectiveWorkspaceId,
          })

          yield* requireUpdateClaimSupportStatusAccessEffect({
            authorization: input.authorization,
            organizationId: claim.organizationId,
            repository,
            resource: evidenceClaimScopeAccessResource({
              organizationId: claim.organizationId,
              workspaceId: claim.workspaceId,
            }),
            workspaceId: claim.workspaceId ?? null,
          })

          if (!hasMeaningfulSupportUpdate(claim, normalized)) {
            return yield* Effect.fail(
              new EvidenceClaimUnchangedError({
                evidenceClaimId: claim.id,
              })
            )
          }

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
            previousConfidenceScore: claim.confidenceScore,
            previousSupportStatus: claim.supportStatus,
          })

          return updated
        })
      )
    }
  )

  return {
    createClaimEffect,
    getClaimBundleEffect,
    getClaimEffect,
    listClaimsEffect,
    updateClaimSupportStatusEffect,
  }
}

function createEvidenceClaimBundle(
  claim: EvidenceClaimBundle["claim"],
  citations: EvidenceClaimBundle["citations"]
): EvidenceClaimBundle {
  return {
    citationCount: citations.length,
    citations,
    claim,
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
  }
}

function hasMeaningfulSupportUpdate(
  claim: {
    readonly confidenceScore: number | null
    readonly supportStatus: string
  },
  values: {
    readonly confidenceScore?: number | null
    readonly supportStatus: string
  }
): boolean {
  if (values.supportStatus !== claim.supportStatus) {
    return true
  }

  return values.confidenceScore !== undefined && values.confidenceScore !== claim.confidenceScore
}
