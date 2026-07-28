import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { auditEvent, organization, workspace, workspaceOutboxEvent } from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import type { WorkspaceAccessAuthorizationInput, WorkspaceActorContext } from "./actors.js"
import { workspaceAuditActions } from "./audit/index.js"
import {
  WorkspaceAuditRecordError,
  WorkspaceOutboxRepositoryError,
  WorkspaceQueuePublishError,
} from "./errors.js"
import type { WorkspaceQueuePublisher } from "./queues/index.js"
import { createDrizzleWorkspaceRepository } from "./repository.js"
import { createWorkspacesService } from "./service.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  vi.restoreAllMocks()

  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("workspaces service transaction integration", () => {
  it("commits workspace creation and required audit before queue fan-out", async () => {
    const organizationRecord = await createTestOrganization("create_commit")
    const queuePublisher = createWorkspaceQueuePublisherStub()
    const service = createWorkspacesService({
      queuePublisher,
    })

    const record = await Effect.runPromise(
      service.createWorkspaceEffect(createActor(organizationRecord.id), {
        name: "Control Plane",
        organizationId: organizationRecord.id,
        slug: "control-plane",
      })
    )
    const persistedWorkspace = await getWorkspace(record.id, organizationRecord.id)
    const auditEvents = await listWorkspaceAuditEvents(record.id, organizationRecord.id)

    expect(persistedWorkspace?.slug).toBe("control-plane")
    expect(auditEvents.map((event) => event.action)).toEqual([workspaceAuditActions.created])
    expect(queuePublisher.publishWorkspaceCreatedEffect).toHaveBeenCalledWith({
      idempotencyKey: `workspace.created:${record.id}`,
      workspaceId: record.id,
    })
    const outboxEvents = await listWorkspaceOutboxEvents(record.id, organizationRecord.id)
    expect(outboxEvents).toHaveLength(1)
    expect(outboxEvents[0]).toMatchObject({
      attemptCount: 0,
      eventName: "workspace.created",
      idempotencyKey: `workspace.created:${record.id}`,
      payloadJson: {
        workspaceId: record.id,
      },
      status: "delivered",
    })
    expect(outboxEvents[0]?.deliveredAt).toBeInstanceOf(Date)
  })

  it("rolls back workspace creation and skips queue fan-out when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("create_rollback")
    const queuePublisher = createWorkspaceQueuePublisherStub()
    const service = createWorkspacesService({
      queuePublisher,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createWorkspaceEffect(
          createActor(organizationRecord.id, {
            actorId: " ",
          }),
          {
            name: "Control Plane",
            organizationId: organizationRecord.id,
            slug: "control-plane",
          }
        )
      )
    )
    const persistedWorkspace = await getWorkspaceBySlug("control-plane", organizationRecord.id)
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)
    const outboxEvents = await listOrganizationOutboxEvents(organizationRecord.id)

    expect(error).toBeInstanceOf(WorkspaceAuditRecordError)
    expect(persistedWorkspace).toBeNull()
    expect(auditEvents).toEqual([])
    expect(outboxEvents).toEqual([])
    expect(queuePublisher.publishWorkspaceCreatedEffect).not.toHaveBeenCalled()
  })

  it("rolls back workspace and audit writes when outbox persistence fails", async () => {
    const organizationRecord = await createTestOrganization("outbox_rollback")
    const sentinelWorkspace = await createWorkspaceFixture({
      organizationId: organizationRecord.id,
      slug: "sentinel",
    })
    const futureWorkspaceUuid = "11111111-1111-4111-8111-111111111111"
    const futureWorkspaceId = `workspace_${futureWorkspaceUuid}`
    const sentinelOutboxId = `workspace_outbox_sentinel_${crypto.randomUUID()}`
    const conflictingIdempotencyKey = `workspace.created:${futureWorkspaceId}`

    await dbClient.db.insert(workspaceOutboxEvent).values({
      eventName: "workspace.created",
      id: sentinelOutboxId,
      idempotencyKey: conflictingIdempotencyKey,
      organizationId: organizationRecord.id,
      payloadJson: {
        workspaceId: sentinelWorkspace.id,
      },
      workspaceId: sentinelWorkspace.id,
    })

    vi.spyOn(globalThis.crypto, "randomUUID").mockReturnValueOnce(futureWorkspaceUuid)

    const queuePublisher = createWorkspaceQueuePublisherStub()
    const service = createWorkspacesService({
      queuePublisher,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createWorkspaceEffect(createActor(organizationRecord.id), {
          name: "Control Plane",
          organizationId: organizationRecord.id,
          slug: "future-workspace",
        })
      )
    )
    const persistedWorkspace = await getWorkspace(futureWorkspaceId, organizationRecord.id)
    const auditEvents = await listWorkspaceAuditEvents(futureWorkspaceId, organizationRecord.id)
    const outboxEvents = await listWorkspaceOutboxEvents(futureWorkspaceId, organizationRecord.id)
    const sentinelOutboxEvents = await listWorkspaceOutboxEvents(
      sentinelWorkspace.id,
      organizationRecord.id
    )

    expect(error).toBeInstanceOf(WorkspaceOutboxRepositoryError)
    expect(error).toMatchObject({
      _tag: "WorkspaceOutboxRepositoryError",
      operation: "createWorkspaceOutboxEvent",
    })
    expect(persistedWorkspace).toBeNull()
    expect(auditEvents).toEqual([])
    expect(outboxEvents).toEqual([])
    expect(sentinelOutboxEvents).toMatchObject([
      {
        id: sentinelOutboxId,
        idempotencyKey: conflictingIdempotencyKey,
        status: "pending",
        workspaceId: sentinelWorkspace.id,
      },
    ])
    expect(queuePublisher.publishWorkspaceCreatedEffect).not.toHaveBeenCalled()
  })

  it("rolls back workspace updates when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("update_rollback")
    const existing = await createWorkspaceFixture({
      organizationId: organizationRecord.id,
      slug: "control-plane",
    })
    const service = createWorkspacesService()

    const error = await Effect.runPromise(
      Effect.flip(
        service.updateWorkspaceEffect(
          createActor(organizationRecord.id, {
            actorId: " ",
          }),
          {
            workspaceId: existing.id,
            values: {
              name: "Updated Workspace",
              slug: "updated-workspace",
            },
          }
        )
      )
    )
    const persistedWorkspace = await getWorkspace(existing.id, organizationRecord.id)
    const auditEvents = await listWorkspaceAuditEvents(existing.id, organizationRecord.id)

    expect(error).toBeInstanceOf(WorkspaceAuditRecordError)
    expect(persistedWorkspace?.name).toBe(existing.name)
    expect(persistedWorkspace?.slug).toBe("control-plane")
    expect(auditEvents).toEqual([])
  })

  it("rolls back workspace deletes when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("delete_rollback")
    const existing = await createWorkspaceFixture({
      organizationId: organizationRecord.id,
      slug: "control-plane",
    })
    const service = createWorkspacesService()

    const error = await Effect.runPromise(
      Effect.flip(
        service.deleteWorkspaceEffect(
          createActor(organizationRecord.id, {
            actorId: " ",
          }),
          {
            workspaceId: existing.id,
          }
        )
      )
    )
    const persistedWorkspace = await getWorkspace(existing.id, organizationRecord.id)
    const auditEvents = await listWorkspaceAuditEvents(existing.id, organizationRecord.id)

    expect(error).toBeInstanceOf(WorkspaceAuditRecordError)
    expect(persistedWorkspace?.id).toBe(existing.id)
    expect(auditEvents).toEqual([])
  })

  it("leaves a retryable outbox event when post-commit queue publishing fails", async () => {
    const organizationRecord = await createTestOrganization("queue_failure")
    const queuePublisher = createWorkspaceQueuePublisherStub({
      publishWorkspaceCreatedEffect: vi.fn<
        WorkspaceQueuePublisher["publishWorkspaceCreatedEffect"]
      >(() =>
        Effect.fail(new WorkspaceQueuePublishError({ cause: new Error("queue unavailable") }))
      ),
    })
    const service = createWorkspacesService({
      queuePublisher,
    })

    const record = await Effect.runPromise(
      service.createWorkspaceEffect(createActor(organizationRecord.id), {
        name: "Control Plane",
        organizationId: organizationRecord.id,
        slug: "control-plane",
      })
    )
    const persistedWorkspace = await getWorkspaceBySlug("control-plane", organizationRecord.id)
    const auditEvents = persistedWorkspace
      ? await listWorkspaceAuditEvents(persistedWorkspace.id, organizationRecord.id)
      : []
    const outboxEvents = await listWorkspaceOutboxEvents(record.id, organizationRecord.id)

    expect(persistedWorkspace?.slug).toBe("control-plane")
    expect(auditEvents.map((event) => event.action)).toEqual([workspaceAuditActions.created])
    expect(outboxEvents).toMatchObject([
      {
        attemptCount: 1,
        eventName: "workspace.created",
        idempotencyKey: `workspace.created:${record.id}`,
        lastErrorMessage: "Workspace queue event publishing failed.",
        status: "retryable",
      },
    ])
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_workspaces_service_${label}_${runId}`,
    slug: `workspaces-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

function createActor(
  organizationId: string,
  overrides: Partial<WorkspaceActorContext> = {}
): WorkspaceActorContext {
  const actor = {
    actorId: "api_key_1",
    actorType: "api_key",
    configId: "config_1",
    environment: "test",
    organizationId,
    ...overrides,
  } satisfies Omit<WorkspaceActorContext, "authorization"> &
    Pick<Partial<WorkspaceActorContext>, "authorization">

  return {
    ...actor,
    authorization:
      overrides.authorization ??
      createWorkspaceAuthorization({
        apiKeyId: "api_key_1",
        configId: actor.configId,
        environment: actor.environment,
        organizationId,
      }),
  }
}

function createWorkspaceAuthorization(input: {
  readonly apiKeyId: string
  readonly configId?: string | null
  readonly environment?: string | null
  readonly organizationId: string
}): WorkspaceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: input.apiKeyId,
      configId: input.configId,
      environment: input.environment,
      organizationId: input.organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create", "delete", "read", "update"], resource: "workspace" },
    ],
  }
}

async function createWorkspaceFixture(input: {
  readonly organizationId: string
  readonly slug: string
}) {
  const repository = createDrizzleWorkspaceRepository(dbClient.db)
  const runId = crypto.randomUUID().slice(0, 8)

  return Effect.runPromise(
    repository.createWorkspaceEffect({
      description: null,
      id: `workspace_service_${runId}`,
      name: "Control Plane",
      organizationId: input.organizationId,
      slug: input.slug,
    })
  )
}

async function getWorkspace(workspaceId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(workspace)
    .where(and(eq(workspace.id, workspaceId), eq(workspace.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getWorkspaceBySlug(slug: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(workspace)
    .where(and(eq(workspace.slug, slug), eq(workspace.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

function listWorkspaceAuditEvents(workspaceId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, organizationId),
        eq(auditEvent.resourceId, workspaceId),
        eq(auditEvent.resourceType, "workspace")
      )
    )
}

function listOrganizationAuditEvents(organizationId: string) {
  return dbClient.db.select().from(auditEvent).where(eq(auditEvent.organizationId, organizationId))
}

function listWorkspaceOutboxEvents(workspaceId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(workspaceOutboxEvent)
    .where(
      and(
        eq(workspaceOutboxEvent.organizationId, organizationId),
        eq(workspaceOutboxEvent.workspaceId, workspaceId)
      )
    )
}

function listOrganizationOutboxEvents(organizationId: string) {
  return dbClient.db
    .select()
    .from(workspaceOutboxEvent)
    .where(eq(workspaceOutboxEvent.organizationId, organizationId))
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
