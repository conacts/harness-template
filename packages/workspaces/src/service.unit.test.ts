import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { auditTestDate, createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { vi } from "vitest"

import { WorkspaceQueuePublishError, type WorkspaceServiceError } from "./errors.js"
import {
  createInMemoryWorkspaceOutboxRepository,
  type WorkspaceQueuePublisher,
} from "./queues/index.js"
import type { RunWorkspacesLifecycleTransactionEffect } from "./index.js"
import { createWorkspacesService, type WorkspaceServiceEffect } from "./service.js"
import {
  buildWorkspaceActorContext,
  buildWorkspaceAccessAuthorization,
  buildWorkspaceRecord,
  buildWorkspaceUserActorContext,
  createInMemoryWorkspaceRepository,
  workspaceRecordTimestamp,
} from "./testing/index.js"

const now = workspaceRecordTimestamp

const organizationActor = buildWorkspaceActorContext()
const userActor = buildWorkspaceUserActorContext()

describe("workspaces service", () => {
  it.effect("creates workspaces for the current organization", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const { calls, repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      const service = createWorkspacesService({
        audit,
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
        queuePublisher,
      })

      const workspace = yield* service.createWorkspaceEffect(organizationActor, {
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
      const createdWorkspaceInput = calls.createWorkspace[0]

      assert.ok(createdWorkspaceInput)
      assert.deepStrictEqual(
        workspace,
        buildWorkspaceRecord({
          id: createdWorkspaceInput.id,
        })
      )
      expect(calls.createWorkspace).toHaveLength(1)
      expect(createdWorkspaceInput).toEqual({
        description: null,
        id: createdWorkspaceInput.id,
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
      expect(createdWorkspaceInput.id).toMatch(/^workspace_/)
      expect(workspace.updatedAt).toEqual(now)
      expect(queuePublisher.publishWorkspaceCreatedEffect).toHaveBeenCalledWith({
        idempotencyKey: `workspace.created:${workspace.id}`,
        workspaceId: workspace.id,
      })
      const auditEvents = yield* audit.getResourceTimelineEffect({
        organizationId: workspace.organizationId,
        resource: {
          id: workspace.id,
          type: "workspace",
        },
      })

      assert.strictEqual(auditEvents.length, 1)
      assert.deepStrictEqual(auditEvents[0], {
        action: "workspace.created",
        actorId: "key_123",
        actorType: "api_key",
        correlationId: null,
        createdAt: auditTestDate,
        id: "audit_workspace_created",
        idempotencyKey: null,
        message: "Workspace created.",
        metadataJson: {
          actorConfigId: organizationActor.configId,
          actorEnvironment: organizationActor.environment,
          workspaceSlug: "control-plane",
        },
        occurredAt: auditTestDate,
        organizationId: workspace.organizationId,
        outcome: "success",
        requestId: null,
        resourceId: workspace.id,
        resourceType: "workspace",
        targetId: null,
        targetType: null,
        workflowRunId: null,
      })
    })
  )

  it.effect("uses the supplied runner in custom-transaction persistence mode", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const { repository, records } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      let runnerCallCount = 0
      const runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect = (run) =>
        Effect.sync(() => {
          runnerCallCount += 1
        }).pipe(
          Effect.flatMap(() =>
            run({
              auditService: audit,
              outboxRepository,
              repository,
            })
          )
        )
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
        queuePublisher,
        runLifecycleTransactionEffect,
      })

      const workspace = yield* service.createWorkspaceEffect(organizationActor, {
        name: "Custom Transaction",
        organizationId: "org_123",
        slug: "custom-transaction",
      })
      const auditEvents = yield* audit.getResourceTimelineEffect({
        organizationId: workspace.organizationId,
        resource: {
          id: workspace.id,
          type: "workspace",
        },
      })

      assert.strictEqual(runnerCallCount, 1)
      assert.strictEqual(records()[0]?.id, workspace.id)
      assert.strictEqual(auditEvents[0]?.action, "workspace.created")
      expect(outboxRepository.records()).toEqual([
        expect.objectContaining({
          idempotencyKey: `workspace.created:${workspace.id}`,
          status: "delivered",
          workspaceId: workspace.id,
        }),
      ])
      expect(queuePublisher.publishWorkspaceCreatedEffect).toHaveBeenCalledWith({
        idempotencyKey: `workspace.created:${workspace.id}`,
        workspaceId: workspace.id,
      })
    })
  )

  it.effect("does not publish workspace.created when workspace creation is rejected", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
        queuePublisher,
      })

      yield* expectWorkspaceError(
        service.createWorkspaceEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_other",
          slug: "control-plane",
        }),
        "WorkspaceOrganizationForbiddenError"
      )
      expect(calls.createWorkspace).toHaveLength(0)
      expect(queuePublisher.publishWorkspaceCreatedEffect).not.toHaveBeenCalled()
    })
  )

  it.effect("returns a typed conflict for duplicate workspace slugs", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_existing",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        buildWorkspaceRecord({
          id: "workspace_other",
          organizationId: "org_123",
          slug: "operations",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
        queuePublisher,
      })

      yield* expectWorkspaceError(
        service.createWorkspaceEffect(organizationActor, {
          name: "Duplicate Workspace",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "WorkspaceSlugConflictError"
      )
      yield* expectWorkspaceError(
        service.updateWorkspaceEffect(organizationActor, {
          workspaceId: "workspace_other",
          values: {
            slug: "control-plane",
          },
        }),
        "WorkspaceSlugConflictError"
      )
      expect(calls.createWorkspace).toHaveLength(1)
      expect(calls.updateWorkspace).toHaveLength(1)
      expect(queuePublisher.publishWorkspaceCreatedEffect).not.toHaveBeenCalled()
    })
  )

  it.effect("leaves workspace.created retryable when publishing fails after persistence", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const { calls, repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        audit,
        queuePublisher: createWorkspaceQueuePublisherStub({
          publishWorkspaceCreatedEffect: vi.fn<
            WorkspaceQueuePublisher["publishWorkspaceCreatedEffect"]
          >(() =>
            Effect.fail(new WorkspaceQueuePublishError({ cause: new Error("queue unavailable") }))
          ),
        }),
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const workspace = yield* service.createWorkspaceEffect(organizationActor, {
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
      const outboxEvent = outboxRepository.records()[0]

      expect(calls.createWorkspace).toHaveLength(1)
      expect(outboxEvent).toMatchObject({
        attemptCount: 1,
        idempotencyKey: `workspace.created:${workspace.id}`,
        lastErrorMessage: "Workspace queue event publishing failed.",
        status: "retryable",
      })
    })
  )

  it.effect("fails loudly when workspace.created audit recording fails after persistence", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const queuePublisher = createWorkspaceQueuePublisherStub()
      const service = createWorkspacesService({
        audit: createAuditServiceStub({
          recordAuditEventEffect: vi.fn<AuditService["recordAuditEventEffect"]>(() =>
            Effect.fail(
              new AuditInputError({
                field: "organizationId",
                message: "Audit organizationId must be a non-empty string.",
              })
            )
          ),
        }),
        queuePublisher,
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* expectWorkspaceError(
        service.createWorkspaceEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "WorkspaceAuditRecordError"
      )
      expect(calls.createWorkspace).toHaveLength(1)
      expect(outboxRepository.records()).toEqual([])
      expect(queuePublisher.publishWorkspaceCreatedEffect).not.toHaveBeenCalled()
    })
  )

  it.effect("lists only workspaces visible to the organization actor", () =>
    Effect.gen(function* () {
      const { repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_1",
          organizationId: "org_123",
        }),
        buildWorkspaceRecord({
          id: "workspace_2",
          organizationId: "org_other",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const result = yield* service.listWorkspacesEffect(organizationActor, {})

      assert.deepStrictEqual(result, {
        workspaces: [
          buildWorkspaceRecord({
            id: "workspace_1",
            organizationId: "org_123",
          }),
        ],
        total: 1,
      })
    })
  )

  it.effect("summarizes the organization without materializing every workspace", () =>
    Effect.gen(function* () {
      const primaryWorkspaces = [
        buildWorkspaceRecord({
          createdAt: new Date("2026-07-20T00:00:00.000Z"),
          id: "workspace_1",
          organizationId: "org_123",
        }),
        buildWorkspaceRecord({
          createdAt: new Date("2026-07-20T01:00:00.000Z"),
          id: "workspace_2",
          organizationId: "org_123",
        }),
        buildWorkspaceRecord({
          createdAt: new Date("2026-07-20T02:00:00.000Z"),
          id: "workspace_3",
          organizationId: "org_123",
        }),
        buildWorkspaceRecord({
          createdAt: new Date("2026-07-20T03:00:00.000Z"),
          id: "workspace_4",
          organizationId: "org_123",
        }),
      ]
      const { calls, repository } = createInMemoryWorkspaceRepository([
        ...primaryWorkspaces,
        buildWorkspaceRecord({ id: "workspace_other", organizationId: "org_other" }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const result = yield* service.getWorkspaceSummaryEffect(organizationActor, {})

      assert.strictEqual(result.total, 4)
      assert.deepStrictEqual(
        result.workspaces.map(({ id }) => id),
        ["workspace_4", "workspace_3", "workspace_2"]
      )
      assert.deepStrictEqual(calls.getWorkspaceSummary, [{ organizationId: "org_123" }])
    })
  )

  it.effect("updates and deletes workspaces inside the actor organization", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService(
        createIdSequence(["audit_workspace_updated", "audit_workspace_deleted"])
      )
      const { repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_1",
          organizationId: "org_123",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        audit,
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const updated = yield* service.updateWorkspaceEffect(organizationActor, {
        workspaceId: "workspace_1",
        values: {
          description: "Updated description.",
          name: "Updated Workspace",
        },
      })

      assert.deepStrictEqual(updated, {
        createdAt: now,
        description: "Updated description.",
        id: "workspace_1",
        name: "Updated Workspace",
        organizationId: "org_123",
        slug: "control-plane",
        updatedAt: now,
      })

      const deleted = yield* service.deleteWorkspaceEffect(organizationActor, {
        workspaceId: "workspace_1",
      })

      assert.deepStrictEqual(deleted, {
        deleted: true,
        workspaceId: "workspace_1",
      })
      const auditEvents = yield* audit.getResourceTimelineEffect({
        organizationId: organizationActor.organizationId ?? "",
        resource: {
          id: "workspace_1",
          type: "workspace",
        },
      })

      assert.deepStrictEqual(
        auditEvents.map((event) => ({
          action: event.action,
          metadataJson: event.metadataJson,
        })),
        [
          {
            action: "workspace.updated",
            metadataJson: {
              actorConfigId: organizationActor.configId,
              actorEnvironment: organizationActor.environment,
              updatedFields: ["description", "name"],
              workspaceSlug: "control-plane",
            },
          },
          {
            action: "workspace.deleted",
            metadataJson: {
              actorConfigId: organizationActor.configId,
              actorEnvironment: organizationActor.environment,
              workspaceSlug: "control-plane",
            },
          },
        ]
      )
    })
  )

  it.effect(
    "fails loudly when workspace update and delete audit recording fails after persistence",
    () =>
      Effect.gen(function* () {
        const { calls: updateCalls, repository: updateRepository } =
          createInMemoryWorkspaceRepository([
            buildWorkspaceRecord({
              id: "workspace_update",
              organizationId: "org_123",
            }),
          ])
        const updateOutboxRepository = createInMemoryWorkspaceOutboxRepository()
        const updateService = createWorkspacesService({
          audit: createAuditServiceStub({
            recordAuditEventEffect: vi.fn<AuditService["recordAuditEventEffect"]>(() =>
              Effect.fail(
                new AuditInputError({
                  field: "organizationId",
                  message: "Audit organizationId must be a non-empty string.",
                })
              )
            ),
          }),
          getOutboxRepository: () => updateOutboxRepository,
          getRepository: () => updateRepository,
          persistenceMode: "direct",
        })
        const { repository: deleteRepository, records: listDeleteRecords } =
          createInMemoryWorkspaceRepository([
            buildWorkspaceRecord({
              id: "workspace_delete",
              organizationId: "org_123",
            }),
          ])
        const deleteOutboxRepository = createInMemoryWorkspaceOutboxRepository()
        const deleteService = createWorkspacesService({
          audit: createAuditServiceStub({
            recordAuditEventEffect: vi.fn<AuditService["recordAuditEventEffect"]>(() =>
              Effect.fail(
                new AuditInputError({
                  field: "organizationId",
                  message: "Audit organizationId must be a non-empty string.",
                })
              )
            ),
          }),
          getOutboxRepository: () => deleteOutboxRepository,
          getRepository: () => deleteRepository,
          persistenceMode: "direct",
        })

        yield* expectWorkspaceError(
          updateService.updateWorkspaceEffect(organizationActor, {
            workspaceId: "workspace_update",
            values: {
              name: "Updated Workspace",
            },
          }),
          "WorkspaceAuditRecordError"
        )
        yield* expectWorkspaceError(
          deleteService.deleteWorkspaceEffect(organizationActor, {
            workspaceId: "workspace_delete",
          }),
          "WorkspaceAuditRecordError"
        )

        expect(updateCalls.updateWorkspace).toHaveLength(1)
        expect(listDeleteRecords()).toEqual([])
      })
  )

  it.effect("rejects empty workspace updates before persistence", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_1",
          organizationId: "org_123",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* expectWorkspaceError(
        service.updateWorkspaceEffect(organizationActor, {
          workspaceId: "workspace_1",
          values: {},
        }),
        "WorkspaceUpdateEmptyError"
      )
      expect(calls.updateWorkspace).toHaveLength(0)
    })
  )

  it.effect("fails closed for cross-organization access", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryWorkspaceRepository()
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* expectWorkspaceError(
        service.createWorkspaceEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_other",
          slug: "control-plane",
        }),
        "WorkspaceOrganizationForbiddenError"
      )
      yield* expectWorkspaceError(
        service.listWorkspacesEffect(organizationActor, {
          organizationId: "org_other",
        }),
        "WorkspaceOrganizationForbiddenError"
      )
      yield* expectWorkspaceError(
        service.getWorkspaceSummaryEffect(organizationActor, {
          organizationId: "org_other",
        }),
        "WorkspaceOrganizationForbiddenError"
      )
      yield* expectWorkspaceError(
        service.getWorkspaceEffect(userActor, {
          workspaceId: "workspace_1",
        }),
        "WorkspaceOrganizationRequiredError"
      )
      expect(calls.createWorkspace).toHaveLength(0)
    })
  )

  it.effect("returns not found when a workspace is outside the actor organization", () =>
    Effect.gen(function* () {
      const { repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_1",
          organizationId: "org_other",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* expectWorkspaceError(
        service.getWorkspaceEffect(organizationActor, {
          workspaceId: "workspace_1",
        }),
        "WorkspaceNotFoundError"
      )
      yield* expectWorkspaceError(
        service.updateWorkspaceEffect(organizationActor, {
          workspaceId: "workspace_1",
          values: {
            name: "Updated Workspace",
          },
        }),
        "WorkspaceNotFoundError"
      )
      yield* expectWorkspaceError(
        service.deleteWorkspaceEffect(organizationActor, {
          workspaceId: "workspace_1",
        }),
        "WorkspaceNotFoundError"
      )
    })
  )

  it.effect("requires workspace action permissions before durable work", () =>
    Effect.gen(function* () {
      const organizationOnlyActor = buildWorkspaceActorContext({
        authorization: buildWorkspaceAccessAuthorization(organizationActor, [
          { permissions: ["read", "write"], resource: "organization" },
        ]),
      })
      const { calls, repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_1",
          organizationId: "org_123",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* expectWorkspaceError(
        service.listWorkspacesEffect(organizationOnlyActor, {}),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.getWorkspaceSummaryEffect(organizationOnlyActor, {}),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.getWorkspaceEffect(organizationOnlyActor, {
          workspaceId: "workspace_1",
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.createWorkspaceEffect(organizationOnlyActor, {
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.updateWorkspaceEffect(organizationOnlyActor, {
          workspaceId: "workspace_1",
          values: {
            name: "Updated Workspace",
          },
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.deleteWorkspaceEffect(organizationOnlyActor, {
          workspaceId: "workspace_1",
        }),
        "AccessDeniedError"
      )

      expect(calls.createWorkspace).toHaveLength(0)
      expect(calls.updateWorkspace).toHaveLength(0)
    })
  )

  it.effect("validates workspace-scoped actors against persisted workspaces", () =>
    Effect.gen(function* () {
      const scopedActor = buildWorkspaceScopedActor("workspace_1")
      const missingScopedActor = buildWorkspaceScopedActor("workspace_missing")
      const crossOrganizationScopedActor = buildWorkspaceScopedActor("workspace_other")
      const { calls, repository } = createInMemoryWorkspaceRepository([
        buildWorkspaceRecord({
          id: "workspace_1",
          organizationId: "org_123",
        }),
        buildWorkspaceRecord({
          id: "workspace_2",
          organizationId: "org_123",
          slug: "sibling-workspace",
        }),
        buildWorkspaceRecord({
          id: "workspace_other",
          organizationId: "org_other",
        }),
      ])
      const outboxRepository = createInMemoryWorkspaceOutboxRepository()
      const service = createWorkspacesService({
        getOutboxRepository: () => outboxRepository,
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const result = yield* service.listWorkspacesEffect(scopedActor, {})

      assert.deepStrictEqual(result, {
        workspaces: [
          buildWorkspaceRecord({
            id: "workspace_1",
            organizationId: "org_123",
          }),
        ],
        total: 1,
      })
      yield* expectWorkspaceError(
        service.createWorkspaceEffect(missingScopedActor, {
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.createWorkspaceEffect(crossOrganizationScopedActor, {
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.getWorkspaceEffect(scopedActor, {
          workspaceId: "workspace_2",
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.updateWorkspaceEffect(scopedActor, {
          workspaceId: "workspace_2",
          values: {
            name: "Updated Workspace",
          },
        }),
        "AccessDeniedError"
      )
      yield* expectWorkspaceError(
        service.deleteWorkspaceEffect(scopedActor, {
          workspaceId: "workspace_2",
        }),
        "AccessDeniedError"
      )

      assert.deepStrictEqual(calls.findWorkspaceById, [
        {
          organizationId: "org_123",
          workspaceId: "workspace_1",
        },
        {
          organizationId: "org_123",
          workspaceId: "workspace_1",
        },
        {
          organizationId: "org_123",
          workspaceId: "workspace_missing",
        },
        {
          organizationId: "org_123",
          workspaceId: "workspace_other",
        },
        {
          organizationId: "org_123",
          workspaceId: "workspace_2",
        },
        {
          organizationId: "org_123",
          workspaceId: "workspace_2",
        },
        {
          organizationId: "org_123",
          workspaceId: "workspace_2",
        },
      ])
      expect(calls.createWorkspace).toHaveLength(0)
      expect(calls.updateWorkspace).toHaveLength(0)
    })
  )
})

function expectWorkspaceError(
  effect: WorkspaceServiceEffect<unknown>,
  tag: WorkspaceServiceError["_tag"]
) {
  return Effect.gen(function* () {
    const error = yield* Effect.flip(effect)

    assert.strictEqual(error._tag, tag)
  })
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

function createWorkspaceAuditService(
  createId: () => string = () => "audit_workspace_created"
): AuditService {
  const repository = createMemoryAuditEventRepository()

  return createAuditService({
    createId,
    getRepository: () => repository,
    now: () => auditTestDate,
  })
}

function createIdSequence(values: readonly string[]): () => string {
  let index = 0

  return () => values[index++] ?? values[values.length - 1] ?? "audit_workspace_test"
}

function createAuditServiceStub(overrides: Partial<AuditService> = {}): AuditService {
  const audit = createWorkspaceAuditService()

  return {
    checkHealthEffect: overrides.checkHealthEffect ?? audit.checkHealthEffect,
    getResourceTimelineEffect:
      overrides.getResourceTimelineEffect ?? audit.getResourceTimelineEffect,
    listAuditEventsEffect: overrides.listAuditEventsEffect ?? audit.listAuditEventsEffect,
    recordAuditEventEffect: overrides.recordAuditEventEffect ?? audit.recordAuditEventEffect,
  }
}

function buildWorkspaceScopedActor(workspaceId: string) {
  const authorization = buildWorkspaceAccessAuthorization(organizationActor)

  return buildWorkspaceActorContext({
    authorization: {
      ...authorization,
      actor: {
        ...authorization.actor,
        workspaceId,
      },
    },
  })
}
