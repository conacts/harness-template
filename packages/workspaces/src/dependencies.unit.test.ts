import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createWorkspacesDependenciesLayer,
  WorkspaceAuditService,
  WorkspaceQueuePublisherService,
  WorkspacesLifecycleTransactionRunnerService,
  WorkspacesOutboxRepositoryProvider,
  WorkspacesRepositoryProvider,
} from "./dependencies.js"
import {
  createInMemoryWorkspaceOutboxRepository,
  createNoopWorkspaceQueuePublisher,
} from "./queues/index.js"
import type { RunWorkspacesLifecycleTransactionEffect } from "./service/transactions/index.js"
import { createInMemoryWorkspaceRepository } from "./testing/index.js"

describe("workspace dependencies", () => {
  it.effect("provides injected repository, audit, and queue publisher services", () =>
    Effect.gen(function* () {
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const { repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createNoopWorkspaceQueuePublisher()
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        audit,
        queuePublisher,
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
      })

      const resolved = yield* Effect.gen(function* () {
        const auditService = yield* WorkspaceAuditService
        const outboxRepositoryProvider = yield* WorkspacesOutboxRepositoryProvider
        const repositoryProvider = yield* WorkspacesRepositoryProvider
        const queuePublisherService = yield* WorkspaceQueuePublisherService

        return {
          auditService,
          outboxRepository: yield* outboxRepositoryProvider.getOutboxRepositoryEffect(),
          queuePublisherService,
          repository: yield* repositoryProvider.getRepositoryEffect(),
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(resolved.auditService, audit)
      assert.strictEqual(resolved.outboxRepository, outboxRepository)
      assert.strictEqual(resolved.repository, repository)
      assert.strictEqual(resolved.queuePublisherService, queuePublisher)
    })
  )

  it.effect("provides injected lifecycle transaction runners for custom persistence", () =>
    Effect.gen(function* () {
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const { repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect = (run) =>
        run({
          auditService: audit,
          outboxRepository,
          repository,
        })
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        audit,
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        runLifecycleTransactionEffect,
      })

      const resolved = yield* Effect.gen(function* () {
        return yield* WorkspacesLifecycleTransactionRunnerService
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(resolved, runLifecycleTransactionEffect)
    })
  )

  it.effect("shares generated outbox repository with injected lifecycle transaction runners", () =>
    Effect.gen(function* () {
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const { repository } = createInMemoryWorkspaceRepository()
      const runnerOutboxRepository = createInMemoryWorkspaceOutboxRepository()
      const runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect = (run) =>
        run({
          auditService: audit,
          outboxRepository: runnerOutboxRepository,
          repository,
        })
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        audit,
        getRepository: () => repository,
        runLifecycleTransactionEffect,
      })

      const result = yield* Effect.gen(function* () {
        const outboxRepositoryProvider = yield* WorkspacesOutboxRepositoryProvider
        const runner = yield* WorkspacesLifecycleTransactionRunnerService
        const created = yield* runner(({ outboxRepository }) =>
          outboxRepository.createWorkspaceOutboxEventEffect({
            eventName: "workspace.created",
            id: "workspace_outbox_1",
            idempotencyKey: "workspace.created:workspace_1",
            organizationId: "org_123",
            payloadJson: {
              workspaceId: "workspace_1",
            },
            workspaceId: "workspace_1",
          })
        )
        const dispatchOutboxRepository = yield* outboxRepositoryProvider.getOutboxRepositoryEffect()
        const found = yield* dispatchOutboxRepository.findWorkspaceOutboxEventByIdEffect({
          outboxEventId: created.id,
        })

        return {
          found,
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(result.found?.id, "workspace_outbox_1")
      assert.deepStrictEqual(runnerOutboxRepository.records(), [])
    })
  )

  it.effect("maps repository resolver failures to workspace repository errors", () =>
    Effect.gen(function* () {
      const cause = new Error("repository unavailable")
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        getRepository: () => {
          throw cause
        },
      })

      const error = yield* Effect.gen(function* () {
        const repositoryProvider = yield* WorkspacesRepositoryProvider

        return yield* Effect.flip(repositoryProvider.getRepositoryEffect())
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(error._tag, "WorkspaceRepositoryError")
      assert.strictEqual(error.cause, cause)
      assert.strictEqual(error.operation, "resolveWorkspaceRepository")
    })
  )
})
