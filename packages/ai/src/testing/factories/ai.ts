import type { AiOperationTestRecord } from "../types.js"

export function buildAiOperationRecord(
  overrides: Partial<AiOperationTestRecord> = {}
): AiOperationTestRecord {
  return {
    id: "ai_operation_test",
    modelProfile: "default",
    mode: "fake",
    operationKind: "generate_text",
    status: "pending",
    ...overrides,
  }
}
