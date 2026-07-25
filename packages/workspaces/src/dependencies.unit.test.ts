import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, beforeEach, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { vi } from "vitest"

import {
  createWorkspacesDependenciesLayer,
  WorkspaceQueuePublisherService,
  WorkspacesLifecycleTransactionRunnerService,
  WorkspacesOutboxRepositoryProvider,
  WorkspacesRepositoryProvider,
} from "./dependencies.js"
import {
  createInMemoryWorkspaceOutboxRepository,
  createNoopWorkspaceQueuePublisher,
} from "./queues/index.js"
import {
  createWorkspacesLifecycleTransactionRunner,
  type RunWorkspacesLifecycleTransactionEffect,
} from "./service/transactions/index.js"
import { createInMemoryWorkspaceRepository } from "./testing/index.js"

vi.mock("./service/transactions/index.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./service/transactions/index.js")>()

  return {
    ...actual,
    createWorkspacesLifecycleTransactionRunner: vi.fn<
      typeof actual.createWorkspacesLifecycleTransactionRunner
    >(actual.createWorkspacesLifecycleTransactionRunner),
  }
})

describe("workspace dependencies", () => {
  beforeEach(() => {
    vi.mocked(createWorkspacesLifecycleTransactionRunner).mockClear()
  })

  it("selects concise database persistence without dependency overrides", () => {
    createWorkspacesDependenciesLayer()
    createWorkspacesDependenciesLayer({
      persistenceMode: "database",
      queuePublisher: createNoopWorkspaceQueuePublisher(),
    })

    assert.deepStrictEqual(
      vi.mocked(createWorkspacesLifecycleTransactionRunner).mock.calls.map(([input]) => input),
      [{ mode: "database" }, { mode: "database" }]
    )
  })

  it("selects default-store direct persistence only when named explicitly", () => {
    createWorkspacesDependenciesLayer({
      persistenceMode: "direct",
    })

    const runnerInput = vi.mocked(createWorkspacesLifecycleTransactionRunner).mock.calls[0]?.[0]

    if (!runnerInput || runnerInput.mode !== "direct") {
      return assert.fail("Expected the direct lifecycle transaction runner input.")
    }

    assert.strictEqual(typeof runnerInput.resolveOutboxRepositoryEffect, "function")
    assert.strictEqual(typeof runnerInput.resolveRepositoryEffect, "function")
  })

  it.effect("selects direct persistence with one coherent repository pair", () =>
    Effect.gen(function* () {
      const audit = createMemoryAuditService()
      const { repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createNoopWorkspaceQueuePublisher()
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        audit,
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
        queuePublisher,
      })
      const runnerInput = vi.mocked(createWorkspacesLifecycleTransactionRunner).mock.calls[0]?.[0]

      if (!runnerInput || runnerInput.mode !== "direct") {
        return assert.fail("Expected the direct lifecycle transaction runner input.")
      }

      const resolved = yield* Effect.gen(function* () {
        const outboxRepositoryProvider = yield* WorkspacesOutboxRepositoryProvider
        const repositoryProvider = yield* WorkspacesRepositoryProvider
        const queuePublisherService = yield* WorkspaceQueuePublisherService
        const runner = yield* WorkspacesLifecycleTransactionRunnerService
        const transactionRepositories = yield* runner((repositories) =>
          Effect.succeed(repositories)
        )

        return {
          outboxRepository: yield* outboxRepositoryProvider.getOutboxRepositoryEffect(),
          queuePublisherService,
          repository: yield* repositoryProvider.getRepositoryEffect(),
          transactionRepositories,
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(runnerInput.auditService, audit)
      assert.strictEqual(resolved.outboxRepository, outboxRepository)
      assert.strictEqual(resolved.repository, repository)
      assert.strictEqual(resolved.queuePublisherService, queuePublisher)
      assert.strictEqual(resolved.transactionRepositories.auditService, audit)
      assert.strictEqual(resolved.transactionRepositories.outboxRepository, outboxRepository)
      assert.strictEqual(resolved.transactionRepositories.repository, repository)
    })
  )

  it.effect("keeps the custom runner and its explicit post-commit outbox view aligned", () =>
    Effect.gen(function* () {
      const audit = createMemoryAuditService()
      const { repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect = (run) =>
        run({
          auditService: audit,
          outboxRepository,
          repository,
        })
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
      const runnerInput = vi.mocked(createWorkspacesLifecycleTransactionRunner).mock.calls[0]?.[0]

      assert.deepStrictEqual(runnerInput, {
        mode: "custom-transaction",
        runLifecycleTransactionEffect,
      })

      const result = yield* Effect.gen(function* () {
        const outboxRepositoryProvider = yield* WorkspacesOutboxRepositoryProvider
        const repositoryProvider = yield* WorkspacesRepositoryProvider
        const runner = yield* WorkspacesLifecycleTransactionRunnerService
        const created = yield* runner(({ outboxRepository: transactionOutboxRepository }) =>
          transactionOutboxRepository.createWorkspaceOutboxEventEffect({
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
        const postCommitOutboxRepository =
          yield* outboxRepositoryProvider.getOutboxRepositoryEffect()
        const found = yield* postCommitOutboxRepository.findWorkspaceOutboxEventByIdEffect({
          outboxEventId: created.id,
        })

        return {
          found,
          repository: yield* repositoryProvider.getRepositoryEffect(),
          runner,
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(result.runner, runLifecycleTransactionEffect)
      assert.strictEqual(result.repository, repository)
      assert.strictEqual(result.found?.id, "workspace_outbox_1")
      assert.strictEqual(outboxRepository.records()[0]?.id, "workspace_outbox_1")
    })
  )

  it.effect("maps repository and outbox resolver failures to owned errors", () =>
    Effect.gen(function* () {
      const repositoryCause = new Error("repository unavailable")
      const outboxCause = new Error("outbox unavailable")
      const dependenciesLayer = createWorkspacesDependenciesLayer({
        getOutboxRepository: () => {
          throw outboxCause
        },
        getRepository: () => {
          throw repositoryCause
        },
        persistenceMode: "direct",
      })

      const errors = yield* Effect.gen(function* () {
        const outboxRepositoryProvider = yield* WorkspacesOutboxRepositoryProvider
        const repositoryProvider = yield* WorkspacesRepositoryProvider

        return {
          outbox: yield* Effect.flip(outboxRepositoryProvider.getOutboxRepositoryEffect()),
          repository: yield* Effect.flip(repositoryProvider.getRepositoryEffect()),
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(errors.repository._tag, "WorkspaceRepositoryError")
      assert.strictEqual(errors.repository.cause, repositoryCause)
      assert.strictEqual(errors.repository.operation, "resolveWorkspaceRepository")
      assert.strictEqual(errors.outbox._tag, "WorkspaceOutboxRepositoryError")
      assert.strictEqual(errors.outbox.cause, outboxCause)
      assert.strictEqual(errors.outbox.operation, "resolveWorkspaceOutboxRepository")
    })
  )

  it("rejects invalid untyped persistence combinations at construction", () => {
    const audit = createMemoryAuditService()
    const { repository } = createInMemoryWorkspaceRepository()
    const outboxRepository = createInMemoryWorkspaceOutboxRepository()
    const runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect = (run) =>
      run({
        auditService: audit,
        outboxRepository,
        repository,
      })

    assert.throws(
      () =>
        // @ts-expect-error Database persistence rejects repository overrides.
        createWorkspacesDependenciesLayer({
          getOutboxRepository: () => outboxRepository,
          getRepository: () => repository,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        // @ts-expect-error Database persistence rejects audit overrides.
        createWorkspacesDependenciesLayer({
          audit,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        // @ts-expect-error Direct persistence requires the repository pair.
        createWorkspacesDependenciesLayer({
          getRepository: () => repository,
          persistenceMode: "direct",
        }),
      /requires getRepository and getOutboxRepository to be provided together/
    )
    assert.throws(
      () =>
        // @ts-expect-error Direct persistence requires the repository pair.
        createWorkspacesDependenciesLayer({
          getOutboxRepository: () => outboxRepository,
          persistenceMode: "direct",
        }),
      /requires getRepository and getOutboxRepository to be provided together/
    )
    assert.throws(
      () =>
        createWorkspacesDependenciesLayer({
          persistenceMode: "direct",
          // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
          runLifecycleTransactionEffect,
        }),
      /Select custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom transaction persistence requires a lifecycle runner.
        createWorkspacesDependenciesLayer({
          getOutboxRepository: () => outboxRepository,
          getRepository: () => repository,
          persistenceMode: "custom-transaction",
        }),
      /requires runLifecycleTransactionEffect/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom transaction persistence requires both repository views.
        createWorkspacesDependenciesLayer({
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        }),
      /requires getRepository and getOutboxRepository/
    )
    assert.throws(
      () =>
        createWorkspacesDependenciesLayer({
          audit,
          getOutboxRepository: () => outboxRepository,
          getRepository: () => repository,
          // @ts-expect-error Custom transaction persistence rejects audit overrides.
          persistenceMode: "custom-transaction",
          // @ts-expect-error Custom transaction persistence rejects audit overrides.
          runLifecycleTransactionEffect,
        }),
      /runner must provide its transaction-scoped audit service/
    )
    assert.throws(
      () =>
        createWorkspacesDependenciesLayer({
          // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
          persistenceMode: "unsupported",
        }),
      /Unsupported Workspaces persistence mode/
    )
  })
})

function createMemoryAuditService() {
  return createAuditService({
    getRepository: () => createMemoryAuditEventRepository(),
  })
}
