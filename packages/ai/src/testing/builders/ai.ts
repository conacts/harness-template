import type { AiOperationKind, AiOperationMode, AiOperationStatus } from "../../operations.js"
import { buildAiOperationRecord } from "../factories/ai.js"
import type { AiOperationTestRecord } from "../types.js"

export type AiOperationBuilder = {
  readonly build: () => AiOperationTestRecord
  readonly completed: () => AiOperationBuilder
  readonly failed: () => AiOperationBuilder
  readonly id: (value: string) => AiOperationBuilder
  readonly mode: (value: AiOperationMode) => AiOperationBuilder
  readonly modelProfile: (value: string) => AiOperationBuilder
  readonly operationKind: (value: AiOperationKind) => AiOperationBuilder
  readonly status: (value: AiOperationStatus) => AiOperationBuilder
}

export function aiOperationBuilder(
  overrides: Partial<AiOperationTestRecord> = {}
): AiOperationBuilder {
  let values = buildAiOperationRecord(overrides)

  const builder: AiOperationBuilder = {
    build() {
      return { ...values }
    },
    completed() {
      return builder.status("completed")
    },
    failed() {
      return builder.status("failed")
    },
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    mode(value) {
      values = {
        ...values,
        mode: value,
      }

      return builder
    },
    modelProfile(value) {
      values = {
        ...values,
        modelProfile: value,
      }

      return builder
    },
    operationKind(value) {
      values = {
        ...values,
        operationKind: value,
      }

      return builder
    },
    status(value) {
      values = {
        ...values,
        status: value,
      }

      return builder
    },
  }

  return builder
}
