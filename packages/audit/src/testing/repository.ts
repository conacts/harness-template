import { Effect } from "effect"

import type {
  AuditEventRecord,
  AuditEventRepository,
  CreateAuditEventRecordInput,
  ListAuditEventRecordsInput,
} from "../repository.js"
import { AuditRepositoryError } from "../errors.js"
import { compareRepositoryIds } from "../repository-id-ordering.js"
import { auditTestDate } from "./types.js"

export type CreateMemoryAuditEventRepositoryOptions = {
  readonly now?: () => Date
  readonly records?: readonly AuditEventRecord[]
}

export function createMemoryAuditEventRepository(
  options: CreateMemoryAuditEventRepositoryOptions = {}
): AuditEventRepository {
  const now = options.now ?? (() => new Date(auditTestDate.getTime()))
  const records = new Map<string, AuditEventRecord>(
    (options.records ?? []).map((record) => [record.id, record])
  )

  return {
    createAuditEventEffect: (input) =>
      Effect.gen(function* () {
        const record = createAuditEventRecord(input, now())

        if (records.has(record.id)) {
          return yield* Effect.fail(
            new AuditRepositoryError({
              cause: new Error(`Audit event ${record.id} already exists.`),
              operation: "createAuditEvent",
            })
          )
        }

        records.set(record.id, record)

        return record
      }),
    listAuditEventsEffect: (input) =>
      Effect.sync(() =>
        [...records.values()]
          .filter((record) => matchesAuditEventListInput(record, input))
          .sort(sortAuditEventsDescending)
          .slice(0, input.limit)
      ),
  }
}

function createAuditEventRecord(
  input: CreateAuditEventRecordInput,
  createdAt: Date
): AuditEventRecord {
  return {
    action: input.action,
    actorId: input.actorId ?? null,
    actorType: input.actorType,
    correlationId: input.correlationId ?? null,
    createdAt,
    id: input.id,
    idempotencyKey: input.idempotencyKey ?? null,
    message: input.message ?? null,
    metadataJson: input.metadataJson ?? null,
    occurredAt: input.occurredAt ?? createdAt,
    organizationId: input.organizationId,
    outcome: input.outcome,
    requestId: input.requestId ?? null,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    targetId: input.targetId ?? null,
    targetType: input.targetType ?? null,
    workflowRunId: input.workflowRunId ?? null,
  }
}

function matchesAuditEventListInput(
  record: AuditEventRecord,
  input: ListAuditEventRecordsInput
): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (input.action !== undefined && input.action.length > 0 && record.action !== input.action) {
    return false
  }

  if (
    input.idempotencyKey !== null &&
    input.idempotencyKey !== undefined &&
    input.idempotencyKey.length > 0 &&
    record.idempotencyKey !== input.idempotencyKey
  ) {
    return false
  }

  if (input.resource) {
    return record.resourceType === input.resource.type && record.resourceId === input.resource.id
  }

  return true
}

function sortAuditEventsDescending(left: AuditEventRecord, right: AuditEventRecord): number {
  const occurredAtDifference = right.occurredAt.getTime() - left.occurredAt.getTime()

  if (occurredAtDifference !== 0) {
    return occurredAtDifference
  }

  const createdAtDifference = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(right.id, left.id)
}
