import { createEvidenceClaimOperations } from "./claims.js"
import { createEvidenceCitationOperations } from "./citations.js"
import { createCheckHealthEffect, createEvidenceServiceDependencies } from "./dependencies.js"
import type { CreateEvidenceServiceOptions, EvidenceService } from "./types.js"

export function createEvidenceService(options: CreateEvidenceServiceOptions = {}): EvidenceService {
  const dependencies = createEvidenceServiceDependencies(options)

  return {
    ...createEvidenceClaimOperations(dependencies),
    ...createEvidenceCitationOperations(dependencies),
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
