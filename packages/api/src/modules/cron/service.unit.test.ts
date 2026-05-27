import { assert, describe, expect, it, vi } from "@effect/vitest"
import { Effect } from "effect"

import {
  CronWorkflowStartError,
  CronWorkflowStarterMissingError,
  CronWorkspaceOutboxPublisherMissingError,
} from "./errors.js"
import { createCronService, type OrganizationDigestWorkflowStarter } from "./service.js"
import {
  createInMemoryWorkspaceOutboxRepository,
  createWorkspaceCreatedOutboxIdempotencyKey,
  type WorkspaceQueuePublisher,
} from "@repo/workspaces"

const requestedAt = new Date("2026-05-19T00:00:00.000Z")

describe("cron service", () => {
  it.effect("starts the organization digest workflow through the Effect API", () =>
    Effect.gen(function* () {
      const workflows = createWorkflowStarterStub()
      const service = createCronService({
        now: () => requestedAt,
        workflows,
      })

      const result = yield* service.triggerOrganizationDigestEffect()

      assert.deepStrictEqual(result, {
        job: "organization-digest",
        ok: true,
        status: "started",
        workflowRunId: "run_123",
      })
      expect(workflows.startOrganizationDigestEffect).toHaveBeenCalledWith({
        requestedAt: requestedAt.toISOString(),
        trigger: "cron",
      })
    })
  )

  it.effect("fails when the workflow starter is missing", () =>
    Effect.gen(function* () {
      const service = createCronService({
        now: () => requestedAt,
      })

      const error = yield* Effect.flip(service.triggerOrganizationDigestEffect())

      assert.instanceOf(error, CronWorkflowStarterMissingError)
    })
  )

  it.effect("normalizes workflow starter failures", () =>
    Effect.gen(function* () {
      const service = createCronService({
        now: () => requestedAt,
        workflows: createWorkflowStarterStub({
          startOrganizationDigestEffect: vi.fn<
            NonNullable<OrganizationDigestWorkflowStarter["startOrganizationDigestEffect"]>
          >(() => Effect.fail(new Error("workflow unavailable"))),
        }),
      })

      const error = yield* Effect.flip(service.triggerOrganizationDigestEffect())

      assert.instanceOf(error, CronWorkflowStartError)
    })
  )

  it.effect("drains ready workspace outbox events", () =>
    Effect.gen(function* () {
      const repository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      yield* repository.createWorkspaceOutboxEventEffect({
        eventName: "workspace.created",
        id: "workspace_outbox_1",
        idempotencyKey: createWorkspaceCreatedOutboxIdempotencyKey("workspace_123"),
        organizationId: "org_123",
        payloadJson: {
          workspaceId: "workspace_123",
        },
        workspaceId: "workspace_123",
      })
      const service = createCronService({
        now: () => requestedAt,
        workspaceOutboxRepository: repository,
        workspaceQueuePublisher: queuePublisher,
      })

      const result = yield* service.triggerWorkspaceOutboxDrainEffect()

      assert.deepStrictEqual(result, {
        alreadyDelivered: 0,
        delivered: 1,
        job: "workspace-outbox-drain",
        ok: true,
        retryable: 0,
        status: "drained",
        total: 1,
      })
      expect(queuePublisher.publishWorkspaceCreatedEffect).toHaveBeenCalledWith({
        idempotencyKey: "workspace.created:workspace_123",
        workspaceId: "workspace_123",
      })
    })
  )

  it.effect("fails loudly when workspace outbox drain has no queue publisher", () =>
    Effect.gen(function* () {
      const service = createCronService({
        now: () => requestedAt,
        workspaceOutboxRepository: createInMemoryWorkspaceOutboxRepository(),
      })

      const error = yield* Effect.flip(service.triggerWorkspaceOutboxDrainEffect())

      assert.instanceOf(error, CronWorkspaceOutboxPublisherMissingError)
    })
  )
})

function createWorkflowStarterStub(
  overrides: Partial<OrganizationDigestWorkflowStarter> = {}
): OrganizationDigestWorkflowStarter {
  const startOrganizationDigest =
    overrides.startOrganizationDigest ??
    vi.fn<OrganizationDigestWorkflowStarter["startOrganizationDigest"]>(async () => ({
      runId: "run_123",
    }))

  return {
    startOrganizationDigest,
    startOrganizationDigestEffect:
      overrides.startOrganizationDigestEffect ??
      vi.fn<NonNullable<OrganizationDigestWorkflowStarter["startOrganizationDigestEffect"]>>(
        (input) => Effect.promise(() => startOrganizationDigest(input))
      ),
  }
}

function createWorkspaceQueuePublisherStub(
  overrides: Partial<WorkspaceQueuePublisher> = {}
): WorkspaceQueuePublisher {
  return {
    publishWorkspaceCreatedEffect:
      overrides.publishWorkspaceCreatedEffect ??
      vi.fn<WorkspaceQueuePublisher["publishWorkspaceCreatedEffect"]>(() => Effect.void),
  }
}
