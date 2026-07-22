import { Effect } from "effect"

import type { EvidenceServiceDependencies } from "./dependencies.js"
import type { EvidenceService, GetEvidenceClaimLinkTargetInput } from "./types.js"
import { normalizeRequiredTextEffect } from "./validation.js"

export function createEvidenceResourceLinkOperations(
  dependencies: EvidenceServiceDependencies
): Pick<EvidenceService, "getClaimLinkTargetEffect"> {
  const getClaimLinkTargetEffect = Effect.fn("evidence.service.getClaimLinkTarget")(function* (
    input: GetEvidenceClaimLinkTargetInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const evidenceClaimId = yield* normalizeRequiredTextEffect(
      "evidenceClaimId",
      input.evidenceClaimId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const claim = yield* repository.getEvidenceClaimEffect({
      evidenceClaimId,
      organizationId,
    })

    return claim
      ? {
          id: claim.id,
          organizationId: claim.organizationId,
          workspaceId: claim.workspaceId,
        }
      : null
  })

  return { getClaimLinkTargetEffect }
}
