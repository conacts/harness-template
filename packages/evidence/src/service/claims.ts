import { Effect } from "effect"

import {
  recordEvidenceClaimCreatedAuditEffect,
  recordEvidenceSupportStatusUpdatedAuditEffect,
} from "../audit/index.js"
import { EvidenceNotFoundError } from "../errors.js"
import type { EvidenceServiceDependencies } from "./dependencies.js"
import type {
  CreateEvidenceClaimInput,
  EvidenceService,
  GetEvidenceClaimInput,
  ListEvidenceClaimsInput,
  UpdateEvidenceClaimSupportStatusInput,
} from "./types.js"
import {
  defaultClaimListLimit,
  getEvidenceClaimRecordEffect,
  maxClaimListLimit,
  normalizeCreateClaimInputEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeSourceResourceEffect,
  normalizeSupportStatusEffect,
  normalizeUpdateSupportStatusInputEffect,
  normalizeRequiredTextEffect,
} from "./validation.js"

export function createEvidenceClaimOperations(
  dependencies: EvidenceServiceDependencies
): Pick<
  EvidenceService,
  "createClaimEffect" | "getClaimEffect" | "listClaimsEffect" | "updateClaimSupportStatusEffect"
> {
  const createClaimEffect = Effect.fn("evidence.service.createClaim")(function* (
    input: CreateEvidenceClaimInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const recordInput = yield* normalizeCreateClaimInputEffect({
      createClaimId: dependencies.createClaimId,
      input,
      now: dependencies.now,
    })
    const claim = yield* repository.createEvidenceClaimEffect(recordInput)

    yield* recordEvidenceClaimCreatedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      claim,
      context: input.context,
    })

    return claim
  })

  const getClaimEffect = Effect.fn("evidence.service.getClaim")(function* (
    input: GetEvidenceClaimInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getEvidenceClaimRecordEffect(repository, input)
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

    return yield* repository.listEvidenceClaimsEffect({
      limit,
      organizationId,
      sourceResourceId: sourceResource?.id,
      sourceResourceType: sourceResource?.type,
      supportStatus,
      workspaceId: workspaceId ?? undefined,
    })
  })

  const updateClaimSupportStatusEffect = Effect.fn("evidence.service.updateSupportStatus")(
    function* (input: UpdateEvidenceClaimSupportStatusInput) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const claim = yield* getEvidenceClaimRecordEffect(repository, {
        evidenceClaimId: input.evidenceClaimId,
        organizationId: input.organizationId,
      })
      const normalized = yield* normalizeUpdateSupportStatusInputEffect({
        input,
        now: dependencies.now,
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

      yield* recordEvidenceSupportStatusUpdatedAuditEffect(dependencies.auditService, {
        actor: input.actor,
        claim: updated,
        context: input.context,
        previousSupportStatus: claim.supportStatus,
      })

      return updated
    }
  )

  return {
    createClaimEffect,
    getClaimEffect,
    listClaimsEffect,
    updateClaimSupportStatusEffect,
  }
}
