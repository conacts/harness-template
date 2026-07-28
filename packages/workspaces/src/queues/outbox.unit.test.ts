import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { vi } from "vitest"

import { WorkspaceQueuePublishError } from "../errors.js"
import {
  createInMemoryWorkspaceOutboxRepository,
  createWorkspaceCreatedOutboxIdempotencyKey,
  dispatchReadyWorkspaceOutboxEventsEffect,
  dispatchWorkspaceOutboxEventEffect,
  type WorkspaceQueuePublisher,
} from "./index.js"

describe("workspace outbox dispatch", () => {
  it.effect("uses id as the final ascending ready-event tie-breaker", () =>
    Effect.gen(function* () {
      const now = new Date("2026-05-19T00:05:00.000Z")
      const repository = createInMemoryWorkspaceOutboxRepository()

      for (const id of [
        "workspace_outbox_x_a",
        "workspace_outbox_x😀",
        "workspace_outbox_x-a",
        "workspace_outbox_x\uE000",
        "workspace_outbox_xé",
      ]) {
        yield* repository.createWorkspaceOutboxEventEffect({
          eventName: "workspace.created",
          id,
          idempotencyKey: `workspace.created:${id}`,
          organizationId: "org_123",
          payloadJson: { workspaceId: id },
          workspaceId: id,
        })
      }

      const ready = yield* repository.listReadyWorkspaceOutboxEventsEffect({ now })

      assert.deepStrictEqual(
        ready.map((event) => event.id),
        [
          "workspace_outbox_x-a",
          "workspace_outbox_x_a",
          "workspace_outbox_xé",
          "workspace_outbox_x\uE000",
          "workspace_outbox_x😀",
        ]
      )
    })
  )

  it.effect("publishes workspace.created with an idempotency key and marks it delivered", () =>
    Effect.gen(function* () {
      const repository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      const event = yield* repository.createWorkspaceOutboxEventEffect({
        eventName: "workspace.created",
        id: "workspace_outbox_1",
        idempotencyKey: createWorkspaceCreatedOutboxIdempotencyKey("workspace_123"),
        organizationId: "org_123",
        payloadJson: {
          workspaceId: "workspace_123",
        },
        workspaceId: "workspace_123",
      })

      const result = yield* dispatchWorkspaceOutboxEventEffect({
        now: () => new Date("2026-05-19T00:05:00.000Z"),
        outboxEventId: event.id,
        queuePublisher,
        repository,
      })
      const stored = repository.records()[0]

      assert.deepStrictEqual(result, {
        outboxEventId: event.id,
        status: "delivered",
      })
      expect(queuePublisher.publishWorkspaceCreatedEffect).toHaveBeenCalledWith({
        idempotencyKey: "workspace.created:workspace_123",
        workspaceId: "workspace_123",
      })
      expect(stored).toMatchObject({
        attemptCount: 0,
        deliveredAt: new Date("2026-05-19T00:05:00.000Z"),
        status: "delivered",
      })
    })
  )

  it.effect("keeps publish failures retryable for a later dispatcher run", () =>
    Effect.gen(function* () {
      const repository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub({
        publishWorkspaceCreatedEffect: vi.fn<
          WorkspaceQueuePublisher["publishWorkspaceCreatedEffect"]
        >(() => Effect.fail(new WorkspaceQueuePublishError({ cause: new Error("offline") }))),
      })
      const event = yield* repository.createWorkspaceOutboxEventEffect({
        eventName: "workspace.created",
        id: "workspace_outbox_1",
        idempotencyKey: "workspace.created:workspace_123",
        organizationId: "org_123",
        payloadJson: {
          workspaceId: "workspace_123",
        },
        workspaceId: "workspace_123",
      })

      const result = yield* dispatchWorkspaceOutboxEventEffect({
        now: () => new Date("2026-05-19T00:05:00.000Z"),
        outboxEventId: event.id,
        queuePublisher,
        repository,
        retryDelayMs: 30_000,
      })
      const stored = repository.records()[0]

      assert.deepStrictEqual(result, {
        outboxEventId: event.id,
        status: "retryable",
      })
      expect(stored).toMatchObject({
        attemptCount: 1,
        lastErrorMessage: "Workspace queue event publishing failed.",
        nextAttemptAt: new Date("2026-05-19T00:05:30.000Z"),
        status: "retryable",
      })
    })
  )

  it.effect("does not regress a concurrently delivered event back to retryable", () =>
    Effect.gen(function* () {
      const repository = createInMemoryWorkspaceOutboxRepository()
      const event = yield* repository.createWorkspaceOutboxEventEffect({
        eventName: "workspace.created",
        id: "workspace_outbox_1",
        idempotencyKey: "workspace.created:workspace_123",
        organizationId: "org_123",
        payloadJson: {
          workspaceId: "workspace_123",
        },
        workspaceId: "workspace_123",
      })
      const queuePublisher = createWorkspaceQueuePublisherStub({
        publishWorkspaceCreatedEffect: vi.fn<
          WorkspaceQueuePublisher["publishWorkspaceCreatedEffect"]
        >(() =>
          repository
            .markWorkspaceOutboxEventDeliveredEffect({
              deliveredAt: new Date("2026-05-19T00:04:00.000Z"),
              outboxEventId: event.id,
            })
            .pipe(
              Effect.orDie,
              Effect.flatMap(() =>
                Effect.fail(new WorkspaceQueuePublishError({ cause: new Error("late failure") }))
              )
            )
        ),
      })

      const result = yield* dispatchWorkspaceOutboxEventEffect({
        now: () => new Date("2026-05-19T00:05:00.000Z"),
        outboxEventId: event.id,
        queuePublisher,
        repository,
        retryDelayMs: 30_000,
      })
      const stored = repository.records()[0]

      assert.deepStrictEqual(result, {
        outboxEventId: event.id,
        status: "already_delivered",
      })
      expect(stored).toMatchObject({
        attemptCount: 0,
        deliveredAt: new Date("2026-05-19T00:04:00.000Z"),
        lastErrorMessage: null,
        nextAttemptAt: null,
        status: "delivered",
      })
    })
  )

  it.effect("validates stored payloads before publishing", () =>
    Effect.gen(function* () {
      const repository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      const event = yield* repository.createWorkspaceOutboxEventEffect({
        eventName: "workspace.created",
        id: "workspace_outbox_1",
        idempotencyKey: "workspace.created:workspace_123",
        organizationId: "org_123",
        payloadJson: {
          workspaceId: "",
        },
        workspaceId: "workspace_123",
      })

      const result = yield* dispatchReadyWorkspaceOutboxEventsEffect({
        now: () => new Date("2026-05-19T00:05:00.000Z"),
        queuePublisher,
        repository,
      })
      const stored = repository.records()[0]

      assert.deepStrictEqual(result, [
        {
          outboxEventId: event.id,
          status: "retryable",
        },
      ])
      expect(queuePublisher.publishWorkspaceCreatedEffect).not.toHaveBeenCalled()
      expect(stored).toMatchObject({
        attemptCount: 1,
        lastErrorMessage: "Workspace outbox event payload is invalid.",
        status: "retryable",
      })
    })
  )
})

function createWorkspaceQueuePublisherStub(
  overrides: Partial<WorkspaceQueuePublisher> = {}
): WorkspaceQueuePublisher {
  return {
    publishWorkspaceCreatedEffect:
      overrides.publishWorkspaceCreatedEffect ??
      vi.fn<WorkspaceQueuePublisher["publishWorkspaceCreatedEffect"]>(() => Effect.void),
  }
}
