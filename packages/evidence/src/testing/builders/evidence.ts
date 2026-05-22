import { buildEvidenceRecord } from "../factories/evidence.js"
import type { EvidenceTestRecord } from "../types.js"

export type EvidenceBuilder = {
  readonly id: (value: string) => EvidenceBuilder
  readonly name: (value: string) => EvidenceBuilder
  readonly build: () => EvidenceTestRecord
}

export function evidenceBuilder(overrides: Partial<EvidenceTestRecord> = {}): EvidenceBuilder {
  let values = buildEvidenceRecord(overrides)

  const builder: EvidenceBuilder = {
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    name(value) {
      values = {
        ...values,
        name: value,
      }

      return builder
    },
    build() {
      return { ...values }
    },
  }

  return builder
}
