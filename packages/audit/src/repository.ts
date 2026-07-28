import { and, desc, eq, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import { auditEvent } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import { AuditRepositoryError } from "./errors.js"
import type { AuditActorType, AuditOutcome, AuditResource } from "./events.js"
import type { AuditMetadata } from "./metadata.js"
import { postgresCText } from "./repository-ordering.js"

export type AuditEventRecord = InferSelectModel<typeof auditEvent>
type AuditDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select">

export type CreateAuditEventRecordInput = {
  readonly action: string
  readonly actorId?: string | null
  readonly actorType: AuditActorType
  readonly correlationId?: string | null
  readonly id: string
  readonly idempotencyKey?: string | null
  readonly message?: string | null
  readonly metadataJson?: AuditMetadata | null
  readonly occurredAt?: Date
  readonly organizationId: string
  readonly outcome: AuditOutcome
  readonly requestId?: string | null
  readonly resourceId: string
  readonly resourceType: string
  readonly targetId?: string | null
  readonly targetType?: string | null
  readonly workflowRunId?: string | null
}

export type ListAuditEventRecordsInput = {
  readonly action?: string
  readonly idempotencyKey?: string | null
  readonly limit: number
  readonly organizationId: string
  readonly resource?: AuditResource
}

export type AuditEventRepository = {
  readonly createAuditEventEffect: (
    input: CreateAuditEventRecordInput
  ) => Effect.Effect<AuditEventRecord, AuditRepositoryError>
  readonly listAuditEventsEffect: (
    input: ListAuditEventRecordsInput
  ) => Effect.Effect<AuditEventRecord[], AuditRepositoryError>
}

export function createDrizzleAuditEventRepository(database: AuditDatabase): AuditEventRepository {
  const createAuditEventEffect = Effect.fn("audit.repository.create")(function* (
    input: CreateAuditEventRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(auditEvent).values(input).returning(),
      catch: (cause) =>
        new AuditRepositoryError({
          cause,
          operation: "createAuditEvent",
        }),
    })

    return yield* requireSingleAuditEvent(rows, {
      message: "Audit event insert did not return a row.",
      operation: "createAuditEvent",
    })
  })
  const listAuditEventsEffect = Effect.fn("audit.repository.list")(function* (
    input: ListAuditEventRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(auditEvent)
          .where(and(...createAuditEventConditions(input)))
          .orderBy(
            desc(auditEvent.occurredAt),
            desc(auditEvent.createdAt),
            desc(postgresCText(auditEvent.id))
          )
          .limit(input.limit),
      catch: (cause) =>
        new AuditRepositoryError({
          cause,
          operation: "listAuditEvents",
        }),
    })
  })

  return {
    createAuditEventEffect,
    listAuditEventsEffect,
  }
}

export const createDefaultAuditEventRepositoryEffect = Effect.fn("audit.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new AuditRepositoryError({
          cause,
          operation: "createDefaultAuditEventRepository",
        }),
    })

    return createDrizzleAuditEventRepository(db)
  }
)

function createAuditEventConditions(input: ListAuditEventRecordsInput) {
  const conditions = [eq(auditEvent.organizationId, input.organizationId)]

  if (input.resource) {
    conditions.push(eq(auditEvent.resourceType, input.resource.type))
    conditions.push(eq(auditEvent.resourceId, input.resource.id))
  }

  if (input.action !== undefined && input.action.length > 0) {
    conditions.push(eq(auditEvent.action, input.action))
  }

  if (
    input.idempotencyKey !== null &&
    input.idempotencyKey !== undefined &&
    input.idempotencyKey.length > 0
  ) {
    conditions.push(eq(auditEvent.idempotencyKey, input.idempotencyKey))
  }

  return conditions
}

function requireSingleAuditEvent(
  rows: AuditEventRecord[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<AuditEventRecord, AuditRepositoryError> {
  const row = rows[0]

  if (!row) {
    return Effect.fail(
      new AuditRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
