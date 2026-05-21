import type { AiOperationKind, AiOperationMode, AiOperationStatus } from "../operations.js"

export const aiTestDate = new Date("2026-01-01T00:00:00.000Z")

export type AiOperationTestRecord = {
  readonly id: string
  readonly modelProfile: string
  readonly mode: AiOperationMode
  readonly operationKind: AiOperationKind
  readonly status: AiOperationStatus
}
