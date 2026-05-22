import type { EvidenceClaimRecord } from "../../repository.js"
import { buildEvidenceClaimRecord } from "../factories/evidence.js"

export type EvidenceClaimBuilder = {
  readonly build: () => EvidenceClaimRecord
  readonly claimText: (value: string) => EvidenceClaimBuilder
  readonly id: (value: string) => EvidenceClaimBuilder
  readonly organizationId: (value: string) => EvidenceClaimBuilder
}

export function evidenceClaimBuilder(
  overrides: Partial<EvidenceClaimRecord> = {}
): EvidenceClaimBuilder {
  let values = buildEvidenceClaimRecord(overrides)

  const builder: EvidenceClaimBuilder = {
    build() {
      return { ...values }
    },
    claimText(value) {
      values = {
        ...values,
        claimText: value,
      }

      return builder
    },
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    organizationId(value) {
      values = {
        ...values,
        organizationId: value,
      }

      return builder
    },
  }

  return builder
}
