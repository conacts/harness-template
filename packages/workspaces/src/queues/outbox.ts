import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm"
import { Effect } from "effect"

import {
  type WorkspaceOutboxEvent,
  type WorkspaceOutboxEventName,
  workspaceOutboxEvent,
  type WorkspaceOutboxEventPayload,
} from "@repo/db/schema"
import type { DatabaseRepositoryExecutor, DefaultDatabaseExecutor } from "@repo/db/transaction"

import {
  WorkspaceOutboxEventNotFoundError,
  WorkspaceOutboxPayloadError,
  WorkspaceOutboxRepositoryError,
  type WorkspaceOutboxError,
  type WorkspaceQueuePublishError,
} from "../errors.js"
import { compareRepositoryIds, postgresCText } from "../repository-ordering.js"
import type { WorkspaceQueuePublisher } from "./publishers.js"
import {
  workspaceCreatedQueuePayloadSchema,
  type WorkspaceCreatedQueuePayload,
} from "./handlers.js"

type WorkspaceOutboxDatabase = DatabaseRepositoryExecutor | DefaultDatabaseExecutor

export type CreateWorkspaceOutboxEventInput = {
  readonly eventName: WorkspaceOutboxEventName
  readonly id: string
  readonly idempotencyKey: string
  readonly organizationId: string
  readonly payloadJson: WorkspaceOutboxEventPayload
  readonly workspaceId: string
}

export type ListReadyWorkspaceOutboxEventsInput = {
  readonly limit?: number
  readonly now?: Date
}

export type MarkWorkspaceOutboxEventRetryableInput = {
  readonly errorMessage: string
  readonly nextAttemptAt: Date
  readonly outboxEventId: string
}

export type WorkspaceOutboxRepository = {
  readonly createWorkspaceOutboxEventEffect: (
    input: CreateWorkspaceOutboxEventInput
  ) => Effect.Effect<WorkspaceOutboxEvent, WorkspaceOutboxRepositoryError>
  readonly findWorkspaceOutboxEventByIdEffect: (input: {
    readonly outboxEventId: string
  }) => Effect.Effect<WorkspaceOutboxEvent | null, WorkspaceOutboxRepositoryError>
  readonly listReadyWorkspaceOutboxEventsEffect: (
    input?: ListReadyWorkspaceOutboxEventsInput
  ) => Effect.Effect<WorkspaceOutboxEvent[], WorkspaceOutboxRepositoryError>
  readonly markWorkspaceOutboxEventDeliveredEffect: (input: {
    readonly outboxEventId: string
    readonly deliveredAt: Date
  }) => Effect.Effect<WorkspaceOutboxEvent | null, WorkspaceOutboxRepositoryError>
  readonly markWorkspaceOutboxEventRetryableEffect: (
    input: MarkWorkspaceOutboxEventRetryableInput
  ) => Effect.Effect<WorkspaceOutboxEvent | null, WorkspaceOutboxRepositoryError>
}

export type DispatchWorkspaceOutboxEventInput = {
  readonly now?: () => Date
  readonly outboxEventId: string
  readonly queuePublisher: WorkspaceQueuePublisher
  readonly repository: WorkspaceOutboxRepository
  readonly retryDelayMs?: number
}

export type DispatchReadyWorkspaceOutboxEventsInput = {
  readonly limit?: number
  readonly now?: () => Date
  readonly queuePublisher: WorkspaceQueuePublisher
  readonly repository: WorkspaceOutboxRepository
  readonly retryDelayMs?: number
}

export type WorkspaceOutboxDispatchResult = {
  readonly outboxEventId: string
  readonly status: "already_delivered" | "delivered" | "retryable"
}

export function createWorkspaceOutboxEventId(): string {
  return `workspace_outbox_${crypto.randomUUID()}`
}

export function createWorkspaceCreatedOutboxIdempotencyKey(workspaceId: string): string {
  return `workspace.created:${workspaceId}`
}

export function createDrizzleWorkspaceOutboxRepository(
  database: WorkspaceOutboxDatabase
): WorkspaceOutboxRepository {
  const createWorkspaceOutboxEventEffect = Effect.fn("workspaces.outbox.repository.create")(
    function* (input: CreateWorkspaceOutboxEventInput) {
      const rows = yield* Effect.tryPromise({
        try: () => database.insert(workspaceOutboxEvent).values(input).returning(),
        catch: (cause) =>
          new WorkspaceOutboxRepositoryError({
            cause,
            operation: "createWorkspaceOutboxEvent",
          }),
      })

      return yield* requireSingleOutboxEvent(rows, {
        message: "Workspace outbox insert did not return a row.",
        operation: "createWorkspaceOutboxEvent",
      })
    }
  )

  const findWorkspaceOutboxEventByIdEffect = Effect.fn("workspaces.outbox.repository.findById")(
    function* (input: { readonly outboxEventId: string }) {
      return yield* Effect.tryPromise({
        try: async () => {
          const rows = await database
            .select()
            .from(workspaceOutboxEvent)
            .where(eq(workspaceOutboxEvent.id, input.outboxEventId))
            .limit(1)

          return rows[0] ?? null
        },
        catch: (cause) =>
          new WorkspaceOutboxRepositoryError({
            cause,
            operation: "findWorkspaceOutboxEventById",
          }),
      })
    }
  )

  const listReadyWorkspaceOutboxEventsEffect = Effect.fn("workspaces.outbox.repository.listReady")(
    function* (input: ListReadyWorkspaceOutboxEventsInput = {}) {
      const now = input.now ?? new Date()

      return yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(workspaceOutboxEvent)
            .where(
              and(
                inArray(workspaceOutboxEvent.status, ["pending", "retryable"]),
                or(
                  isNull(workspaceOutboxEvent.nextAttemptAt),
                  lte(workspaceOutboxEvent.nextAttemptAt, now)
                )
              )
            )
            .orderBy(
              asc(workspaceOutboxEvent.createdAt),
              asc(postgresCText(workspaceOutboxEvent.id))
            )
            .limit(input.limit ?? 25),
        catch: (cause) =>
          new WorkspaceOutboxRepositoryError({
            cause,
            operation: "listReadyWorkspaceOutboxEvents",
          }),
      })
    }
  )

  const markWorkspaceOutboxEventDeliveredEffect = Effect.fn(
    "workspaces.outbox.repository.markDelivered"
  )(function* (input: { readonly outboxEventId: string; readonly deliveredAt: Date }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .update(workspaceOutboxEvent)
          .set({
            deliveredAt: input.deliveredAt,
            lastErrorMessage: null,
            nextAttemptAt: null,
            status: "delivered",
          })
          .where(
            and(
              eq(workspaceOutboxEvent.id, input.outboxEventId),
              inArray(workspaceOutboxEvent.status, ["pending", "retryable"])
            )
          )
          .returning()

        return rows[0] ?? null
      },
      catch: (cause) =>
        new WorkspaceOutboxRepositoryError({
          cause,
          operation: "markWorkspaceOutboxEventDelivered",
        }),
    })
  })

  const markWorkspaceOutboxEventRetryableEffect = Effect.fn(
    "workspaces.outbox.repository.markRetryable"
  )(function* (input: MarkWorkspaceOutboxEventRetryableInput) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .update(workspaceOutboxEvent)
          .set({
            attemptCount: sql`${workspaceOutboxEvent.attemptCount} + 1`,
            lastErrorMessage: input.errorMessage,
            nextAttemptAt: input.nextAttemptAt,
            status: "retryable",
          })
          .where(
            and(
              eq(workspaceOutboxEvent.id, input.outboxEventId),
              inArray(workspaceOutboxEvent.status, ["pending", "retryable"])
            )
          )
          .returning()

        return rows[0] ?? null
      },
      catch: (cause) =>
        new WorkspaceOutboxRepositoryError({
          cause,
          operation: "markWorkspaceOutboxEventRetryable",
        }),
    })
  })

  return {
    createWorkspaceOutboxEventEffect,
    findWorkspaceOutboxEventByIdEffect,
    listReadyWorkspaceOutboxEventsEffect,
    markWorkspaceOutboxEventDeliveredEffect,
    markWorkspaceOutboxEventRetryableEffect,
  }
}

export const createDefaultWorkspaceOutboxRepositoryEffect = Effect.fn(
  "workspaces.outbox.repository.createDefault"
)(function* () {
  const { db } = yield* Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new WorkspaceOutboxRepositoryError({
        cause,
        operation: "createDefaultWorkspaceOutboxRepository",
      }),
  })

  return createDrizzleWorkspaceOutboxRepository(db)
})

export function createInMemoryWorkspaceOutboxRepository(
  records: WorkspaceOutboxEvent[] = []
): WorkspaceOutboxRepository & { readonly records: () => WorkspaceOutboxEvent[] } {
  let outboxEvents = [...records]

  return {
    createWorkspaceOutboxEventEffect: (input) =>
      Effect.sync(() => {
        const now = new Date("2026-05-19T00:00:00.000Z")
        const record = {
          ...input,
          attemptCount: 0,
          createdAt: now,
          deliveredAt: null,
          lastErrorMessage: null,
          nextAttemptAt: null,
          status: "pending",
          updatedAt: now,
        } satisfies WorkspaceOutboxEvent

        outboxEvents = [record, ...outboxEvents]

        return record
      }),
    findWorkspaceOutboxEventByIdEffect: (input) =>
      Effect.sync(() => outboxEvents.find((event) => event.id === input.outboxEventId) ?? null),
    listReadyWorkspaceOutboxEventsEffect: (input = {}) =>
      Effect.sync(() => {
        const now = input.now ?? new Date()

        return outboxEvents
          .filter(
            (event) =>
              (event.status === "pending" || event.status === "retryable") &&
              (!event.nextAttemptAt || event.nextAttemptAt <= now)
          )
          .sort(sortWorkspaceOutboxEventsAscending)
          .slice(0, input.limit ?? 25)
      }),
    markWorkspaceOutboxEventDeliveredEffect: (input) =>
      Effect.sync(() => {
        const index = outboxEvents.findIndex((event) => event.id === input.outboxEventId)

        if (index === -1) {
          return null
        }

        const current = outboxEvents[index]
        if (!current) {
          return null
        }
        if (current.status === "delivered") {
          return null
        }
        const updated = {
          ...current,
          deliveredAt: input.deliveredAt,
          lastErrorMessage: null,
          nextAttemptAt: null,
          status: "delivered",
          updatedAt: input.deliveredAt,
        } satisfies WorkspaceOutboxEvent

        outboxEvents = [...outboxEvents.slice(0, index), updated, ...outboxEvents.slice(index + 1)]

        return updated
      }),
    markWorkspaceOutboxEventRetryableEffect: (input) =>
      Effect.sync(() => {
        const index = outboxEvents.findIndex((event) => event.id === input.outboxEventId)

        if (index === -1) {
          return null
        }

        const current = outboxEvents[index]
        if (!current) {
          return null
        }
        if (current.status === "delivered") {
          return null
        }
        const updated = {
          ...current,
          attemptCount: current.attemptCount + 1,
          lastErrorMessage: input.errorMessage,
          nextAttemptAt: input.nextAttemptAt,
          status: "retryable",
          updatedAt: input.nextAttemptAt,
        } satisfies WorkspaceOutboxEvent

        outboxEvents = [...outboxEvents.slice(0, index), updated, ...outboxEvents.slice(index + 1)]

        return updated
      }),
    records: () => [...outboxEvents],
  }
}

function sortWorkspaceOutboxEventsAscending(
  left: WorkspaceOutboxEvent,
  right: WorkspaceOutboxEvent
): number {
  const createdAtDifference = left.createdAt.getTime() - right.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(left.id, right.id)
}

export const dispatchWorkspaceOutboxEventEffect = Effect.fn("workspaces.outbox.dispatch")(
  function* (input: DispatchWorkspaceOutboxEventInput) {
    const event = yield* input.repository.findWorkspaceOutboxEventByIdEffect({
      outboxEventId: input.outboxEventId,
    })

    if (!event) {
      return yield* Effect.fail(
        new WorkspaceOutboxEventNotFoundError({ outboxEventId: input.outboxEventId })
      )
    }

    if (event.status === "delivered") {
      return {
        outboxEventId: event.id,
        status: "already_delivered",
      } satisfies WorkspaceOutboxDispatchResult
    }

    return yield* parseWorkspaceOutboxEventPayloadEffect(event).pipe(
      Effect.matchEffect({
        onFailure: (cause) => markOutboxEventRetryableEffect(input, cause),
        onSuccess: (payload) =>
          input.queuePublisher
            .publishWorkspaceCreatedEffect({
              idempotencyKey: event.idempotencyKey,
              workspaceId: payload.workspaceId,
            })
            .pipe(
              Effect.matchEffect({
                onFailure: (cause) => markOutboxEventRetryableEffect(input, cause),
                onSuccess: () => markOutboxEventDeliveredEffect(input),
              })
            ),
      })
    )
  }
)

export const dispatchReadyWorkspaceOutboxEventsEffect = Effect.fn(
  "workspaces.outbox.dispatchReady"
)(function* (input: DispatchReadyWorkspaceOutboxEventsInput) {
  const repository = input.repository
  const now = input.now ?? (() => new Date())
  const events = yield* repository.listReadyWorkspaceOutboxEventsEffect({
    limit: input.limit,
    now: now(),
  })

  const results: WorkspaceOutboxDispatchResult[] = []

  for (const event of events) {
    const result = yield* dispatchWorkspaceOutboxEventEffect({
      now,
      outboxEventId: event.id,
      queuePublisher: input.queuePublisher,
      repository,
      retryDelayMs: input.retryDelayMs,
    })

    results.push(result)
  }

  return results
})

function parseWorkspaceOutboxEventPayloadEffect(
  event: WorkspaceOutboxEvent
): Effect.Effect<WorkspaceCreatedQueuePayload, WorkspaceOutboxPayloadError> {
  if (!isWorkspaceCreatedOutboxEventName(event.eventName)) {
    return Effect.fail(
      new WorkspaceOutboxPayloadError({
        cause: new Error(
          `Unsupported workspace outbox event: ${formatOutboxEventName(event.eventName)}`
        ),
        outboxEventId: event.id,
      })
    )
  }

  return Effect.try({
    try: () => workspaceCreatedQueuePayloadSchema.parse(event.payloadJson),
    catch: (cause) =>
      new WorkspaceOutboxPayloadError({
        cause,
        outboxEventId: event.id,
      }),
  })
}

function isWorkspaceCreatedOutboxEventName(value: unknown): value is "workspace.created" {
  return value === "workspace.created"
}

function formatOutboxEventName(value: unknown): string {
  return typeof value === "string" ? value : "unknown"
}

function markOutboxEventDeliveredEffect(
  input: DispatchWorkspaceOutboxEventInput
): Effect.Effect<
  WorkspaceOutboxDispatchResult,
  WorkspaceOutboxEventNotFoundError | WorkspaceOutboxRepositoryError
> {
  const deliveredAt = input.now?.() ?? new Date()

  return input.repository
    .markWorkspaceOutboxEventDeliveredEffect({
      deliveredAt,
      outboxEventId: input.outboxEventId,
    })
    .pipe(Effect.flatMap((event) => resolveOutboxTransitionResultEffect(input, event, "delivered")))
}

function markOutboxEventRetryableEffect(
  input: DispatchWorkspaceOutboxEventInput,
  cause: WorkspaceOutboxPayloadError | WorkspaceQueuePublishError
): Effect.Effect<
  WorkspaceOutboxDispatchResult,
  WorkspaceOutboxEventNotFoundError | WorkspaceOutboxRepositoryError
> {
  const now = input.now?.() ?? new Date()
  const nextAttemptAt = new Date(now.getTime() + (input.retryDelayMs ?? 60_000))

  return input.repository
    .markWorkspaceOutboxEventRetryableEffect({
      errorMessage: getErrorMessage(cause),
      nextAttemptAt,
      outboxEventId: input.outboxEventId,
    })
    .pipe(Effect.flatMap((event) => resolveOutboxTransitionResultEffect(input, event, "retryable")))
}

function resolveOutboxTransitionResultEffect(
  input: DispatchWorkspaceOutboxEventInput,
  updatedEvent: WorkspaceOutboxEvent | null,
  status: "delivered" | "retryable"
): Effect.Effect<
  WorkspaceOutboxDispatchResult,
  WorkspaceOutboxEventNotFoundError | WorkspaceOutboxRepositoryError
> {
  return Effect.gen(function* () {
    if (updatedEvent) {
      return {
        outboxEventId: input.outboxEventId,
        status,
      } satisfies WorkspaceOutboxDispatchResult
    }

    const event = yield* input.repository.findWorkspaceOutboxEventByIdEffect({
      outboxEventId: input.outboxEventId,
    })

    if (!event) {
      return yield* Effect.fail(
        new WorkspaceOutboxEventNotFoundError({ outboxEventId: input.outboxEventId })
      )
    }

    if (event.status === "delivered") {
      return {
        outboxEventId: input.outboxEventId,
        status: "already_delivered",
      } satisfies WorkspaceOutboxDispatchResult
    }

    return yield* Effect.fail(
      new WorkspaceOutboxRepositoryError({
        cause: new Error(`Workspace outbox ${status} transition did not update a ready row.`),
        operation: "resolveWorkspaceOutboxTransition",
      })
    )
  })
}

function requireSingleOutboxEvent(
  rows: WorkspaceOutboxEvent[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<WorkspaceOutboxEvent, WorkspaceOutboxRepositoryError> {
  const row = rows[0]

  if (!row) {
    return Effect.fail(
      new WorkspaceOutboxRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}

function getErrorMessage(cause: WorkspaceOutboxError | WorkspaceQueuePublishError): string {
  if ("message" in cause && typeof cause.message === "string" && cause.message.trim()) {
    return cause.message
  }

  return "Workspace outbox dispatch failed."
}
