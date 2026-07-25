export { createEvidenceService } from "./factory.js"
export { createEvidenceCitationId, createEvidenceClaimId } from "./ids.js"
export type {
  AttachEvidenceCitationInput,
  CreateEvidenceClaimInput,
  CreateEvidenceServiceOptions,
  EvidenceAccessAuthorizationInput,
  EvidenceClaimBundle,
  EvidenceClaimLinkTarget,
  EvidenceHealth,
  EvidencePersistenceMode,
  EvidenceRepositoryResolver,
  EvidenceService,
  EvidenceServiceEffect,
  EvidenceSourceResourceInput,
  GetEvidenceClaimInput,
  GetEvidenceClaimLinkTargetInput,
  ListEvidenceCitationsInput,
  ListEvidenceClaimsInput,
  RunEvidenceLifecycleTransactionEffect,
  UpdateEvidenceClaimSupportStatusInput,
} from "./types.js"
