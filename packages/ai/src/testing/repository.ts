import { Effect } from "effect"

import type {
  AiGenerationRecord,
  AiGenerationRepository,
  AiWorkspaceOrganizationLinkInput,
  CompleteAiGenerationRecordInput,
  CreateAiGenerationRecordInput,
  FailAiGenerationRecordInput,
} from "../repository.js"
import { aiTestDate } from "./types.js"

export type CreateMemoryAiGenerationRepositoryOptions = {
  readonly generations?: readonly AiGenerationRecord[]
  readonly now?: () => Date
  readonly workspaceLinks?: readonly AiWorkspaceOrganizationLinkInput[]
}

export type MemoryAiGenerationRepository = AiGenerationRepository & {
  readonly listGenerations: () => readonly AiGenerationRecord[]
}

export function createMemoryAiGenerationRepository(
  options: CreateMemoryAiGenerationRepositoryOptions = {}
): MemoryAiGenerationRepository {
  const now = options.now ?? (() => aiTestDate)
  const generations = new Map<string, AiGenerationRecord>(
    (options.generations ?? []).map((record) => [record.id, record])
  )
  const workspaceLinks = new Set(
    (options.workspaceLinks ?? []).map((link) => createWorkspaceLinkKey(link))
  )

  return {
    aiGenerationBelongsToScopeEffect: (input) =>
      Effect.sync(() => {
        const generation = generations.get(input.generationId)

        return (
          generation?.organizationId === input.organizationId &&
          generation.workspaceId === input.workspaceId
        )
      }),
    aiWorkspaceBelongsToOrganizationEffect: (input) =>
      Effect.sync(() => workspaceLinks.has(createWorkspaceLinkKey(input))),
    completeGenerationEffect: (input) =>
      Effect.sync(() => {
        const existing = generations.get(input.generationId)

        if (existing?.organizationId !== input.organizationId) {
          return null
        }

        const updated = completeAiGenerationRecord(existing, input)

        generations.set(updated.id, updated)

        return updated
      }),
    createGenerationEffect: (input) =>
      Effect.sync(() => {
        const record = createAiGenerationRecord(input, now())

        generations.set(record.id, record)

        return record
      }),
    failGenerationEffect: (input) =>
      Effect.sync(() => {
        const existing = generations.get(input.generationId)

        if (existing?.organizationId !== input.organizationId) {
          return null
        }

        const updated = failAiGenerationRecord(existing, input)

        generations.set(updated.id, updated)

        return updated
      }),
    listGenerations: () => [...generations.values()],
  }
}

function createWorkspaceLinkKey(input: AiWorkspaceOrganizationLinkInput): string {
  return `${input.organizationId}:${input.id}`
}

function createAiGenerationRecord(
  input: CreateAiGenerationRecordInput,
  createdAt: Date
): AiGenerationRecord {
  return {
    completedAt: null,
    correlationId: input.correlationId ?? null,
    createdAt: input.createdAt ?? createdAt,
    createdByUserId: input.createdByUserId ?? null,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: input.id,
    idempotencyKey: input.idempotencyKey ?? null,
    inputHash: input.inputHash ?? null,
    inputTokens: null,
    latencyMs: null,
    mode: input.mode,
    model: input.model,
    modelProfile: input.modelProfile,
    operationKind: input.operationKind,
    organizationId: input.organizationId,
    outputHash: null,
    outputTokens: null,
    promptId: input.promptId ?? null,
    promptVersion: input.promptVersion ?? null,
    provider: input.provider,
    providerMetadataJson: input.providerMetadataJson ?? null,
    redactedInputJson: input.redactedInputJson ?? null,
    redactedOutputJson: null,
    requestId: input.requestId ?? null,
    startedAt: input.startedAt ?? null,
    status: input.status ?? "pending",
    totalTokens: null,
    updatedAt: input.updatedAt ?? createdAt,
    workflowRunId: input.workflowRunId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function completeAiGenerationRecord(
  existing: AiGenerationRecord,
  input: CompleteAiGenerationRecordInput
): AiGenerationRecord {
  return {
    ...existing,
    completedAt: input.values.completedAt,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    inputTokens: input.values.inputTokens ?? null,
    latencyMs: input.values.latencyMs ?? null,
    outputHash: input.values.outputHash ?? null,
    outputTokens: input.values.outputTokens ?? null,
    providerMetadataJson: input.values.providerMetadataJson ?? existing.providerMetadataJson,
    redactedOutputJson: input.values.redactedOutputJson ?? null,
    status: "completed",
    totalTokens: input.values.totalTokens ?? null,
    updatedAt: input.values.completedAt,
  }
}

function failAiGenerationRecord(
  existing: AiGenerationRecord,
  input: FailAiGenerationRecordInput
): AiGenerationRecord {
  return {
    ...existing,
    completedAt: null,
    errorCode: input.values.errorCode ?? null,
    errorMessage: input.values.errorMessage,
    failedAt: input.values.failedAt,
    providerMetadataJson: input.values.providerMetadataJson ?? existing.providerMetadataJson,
    status: "failed",
    updatedAt: input.values.failedAt,
  }
}
