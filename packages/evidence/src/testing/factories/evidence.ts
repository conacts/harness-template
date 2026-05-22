import type { EvidenceTestRecord } from "../types.js"

export function buildEvidenceRecord(
  overrides: Partial<EvidenceTestRecord> = {}
): EvidenceTestRecord {
  return {
    id: "evidence_test",
    name: "Evidence Test",
    ...overrides,
  }
}
