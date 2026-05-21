import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { auditTestDate, createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { vi } from "vitest"

import { ProjectEventPublishError, type ProjectServiceError } from "./errors.js"
import type { ProjectEvents } from "./events.js"
import { createProjectsService, type ProjectServiceEffect } from "./service.js"
import {
  buildProjectActorContext,
  buildProjectRecord,
  buildProjectUserActorContext,
  createInMemoryProjectRepository,
  projectRecordTimestamp,
} from "./testing/index.js"

const now = projectRecordTimestamp

const organizationActor = buildProjectActorContext()
const userActor = buildProjectUserActorContext()

describe("projects service", () => {
  it.effect("creates projects for the current organization", () =>
    Effect.gen(function* () {
      const audit = createProjectAuditService()
      const { calls, repository } = createInMemoryProjectRepository()
      const events = createProjectEventsStub()
      const service = createProjectsService({
        audit,
        events,
        getRepository: () => repository,
      })

      const project = yield* service.createProjectEffect(organizationActor, {
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
      const createdProjectInput = calls.createProject[0]

      assert.ok(createdProjectInput)
      assert.deepStrictEqual(project, {
        createdAt: now.toISOString(),
        description: null,
        id: createdProjectInput.id,
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
        updatedAt: now.toISOString(),
      })
      expect(calls.createProject).toHaveLength(1)
      expect(createdProjectInput).toEqual({
        description: null,
        id: expect.stringMatching(/^project_/),
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
      expect(project.updatedAt).toBe(now.toISOString())
      expect(events.publishProjectCreatedEffect).toHaveBeenCalledWith({
        projectId: project.id,
      })
      const auditEvents = yield* audit.getResourceTimelineEffect({
        organizationId: project.organizationId,
        resource: {
          id: project.id,
          type: "project",
        },
      })

      assert.strictEqual(auditEvents.length, 1)
      assert.deepStrictEqual(auditEvents[0], {
        action: "project.created",
        actorId: organizationActor.apiKeyId,
        actorType: "api_key",
        correlationId: null,
        createdAt: auditTestDate,
        id: "audit_project_created",
        idempotencyKey: null,
        message: "Project created.",
        metadataJson: {
          actorConfigId: organizationActor.configId,
          actorEnvironment: organizationActor.environment,
          projectSlug: "control-plane",
        },
        occurredAt: auditTestDate,
        organizationId: project.organizationId,
        outcome: "success",
        requestId: null,
        resourceId: project.id,
        resourceType: "project",
        targetId: null,
        targetType: null,
        workflowRunId: null,
      })
    })
  )

  it.effect("does not publish project.created when project creation is rejected", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryProjectRepository()
      const events = createProjectEventsStub()
      const service = createProjectsService({
        events,
        getRepository: () => repository,
      })

      yield* expectProjectError(
        service.createProjectEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_other",
          slug: "control-plane",
        }),
        "ProjectOrganizationForbiddenError"
      )
      expect(calls.createProject).toHaveLength(0)
      expect(events.publishProjectCreatedEffect).not.toHaveBeenCalled()
    })
  )

  it.effect("fails loudly when project.created publishing fails after persistence", () =>
    Effect.gen(function* () {
      const audit = createProjectAuditService()
      const { calls, repository } = createInMemoryProjectRepository()
      const service = createProjectsService({
        audit,
        events: createProjectEventsStub({
          publishProjectCreatedEffect: vi.fn<ProjectEvents["publishProjectCreatedEffect"]>(() =>
            Effect.fail(new ProjectEventPublishError({ cause: new Error("queue unavailable") }))
          ),
        }),
        getRepository: () => repository,
      })

      yield* expectProjectError(
        service.createProjectEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "ProjectEventPublishError"
      )
      expect(calls.createProject).toHaveLength(1)
    })
  )

  it.effect("fails loudly when project.created audit recording fails after persistence", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryProjectRepository()
      const events = createProjectEventsStub()
      const service = createProjectsService({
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
        events,
        getRepository: () => repository,
      })

      yield* expectProjectError(
        service.createProjectEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
        }),
        "ProjectAuditRecordError"
      )
      expect(calls.createProject).toHaveLength(1)
      expect(events.publishProjectCreatedEffect).not.toHaveBeenCalled()
    })
  )

  it.effect("lists only projects visible to the organization actor", () =>
    Effect.gen(function* () {
      const { repository } = createInMemoryProjectRepository([
        buildProjectRecord({
          id: "project_1",
          organizationId: "org_123",
        }),
        buildProjectRecord({
          id: "project_2",
          organizationId: "org_other",
        }),
      ])
      const service = createProjectsService({
        getRepository: () => repository,
      })

      const result = yield* service.listProjectsEffect(organizationActor, {})

      assert.deepStrictEqual(result, {
        projects: [
          {
            createdAt: now.toISOString(),
            description: null,
            id: "project_1",
            name: "Control Plane",
            organizationId: "org_123",
            slug: "control-plane",
            updatedAt: now.toISOString(),
          },
        ],
        total: 1,
      })
    })
  )

  it.effect("updates and deletes projects inside the actor organization", () =>
    Effect.gen(function* () {
      const { repository } = createInMemoryProjectRepository([
        buildProjectRecord({
          id: "project_1",
          organizationId: "org_123",
        }),
      ])
      const service = createProjectsService({
        getRepository: () => repository,
      })

      const updated = yield* service.updateProjectEffect(organizationActor, {
        projectId: "project_1",
        values: {
          description: "Updated description.",
          name: "Updated Project",
        },
      })

      assert.deepStrictEqual(updated, {
        createdAt: now.toISOString(),
        description: "Updated description.",
        id: "project_1",
        name: "Updated Project",
        organizationId: "org_123",
        slug: "control-plane",
        updatedAt: now.toISOString(),
      })

      const deleted = yield* service.deleteProjectEffect(organizationActor, {
        projectId: "project_1",
      })

      assert.deepStrictEqual(deleted, {
        deleted: true,
        projectId: "project_1",
      })
    })
  )

  it.effect("rejects empty project updates before persistence", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryProjectRepository([
        buildProjectRecord({
          id: "project_1",
          organizationId: "org_123",
        }),
      ])
      const service = createProjectsService({
        getRepository: () => repository,
      })

      yield* expectProjectError(
        service.updateProjectEffect(organizationActor, {
          projectId: "project_1",
          values: {},
        }),
        "ProjectUpdateEmptyError"
      )
      expect(calls.updateProject).toHaveLength(0)
    })
  )

  it.effect("fails closed for cross-organization access", () =>
    Effect.gen(function* () {
      const { calls, repository } = createInMemoryProjectRepository()
      const service = createProjectsService({
        getRepository: () => repository,
      })

      yield* expectProjectError(
        service.createProjectEffect(organizationActor, {
          name: "Control Plane",
          organizationId: "org_other",
          slug: "control-plane",
        }),
        "ProjectOrganizationForbiddenError"
      )
      yield* expectProjectError(
        service.listProjectsEffect(organizationActor, {
          organizationId: "org_other",
        }),
        "ProjectOrganizationForbiddenError"
      )
      yield* expectProjectError(
        service.getProjectEffect(userActor, {
          projectId: "project_1",
        }),
        "ProjectOrganizationRequiredError"
      )
      expect(calls.createProject).toHaveLength(0)
    })
  )

  it.effect("returns not found when a project is outside the actor organization", () =>
    Effect.gen(function* () {
      const { repository } = createInMemoryProjectRepository([
        buildProjectRecord({
          id: "project_1",
          organizationId: "org_other",
        }),
      ])
      const service = createProjectsService({
        getRepository: () => repository,
      })

      yield* expectProjectError(
        service.getProjectEffect(organizationActor, {
          projectId: "project_1",
        }),
        "ProjectNotFoundError"
      )
      yield* expectProjectError(
        service.updateProjectEffect(organizationActor, {
          projectId: "project_1",
          values: {
            name: "Updated Project",
          },
        }),
        "ProjectNotFoundError"
      )
      yield* expectProjectError(
        service.deleteProjectEffect(organizationActor, {
          projectId: "project_1",
        }),
        "ProjectNotFoundError"
      )
    })
  )
})

function expectProjectError(
  effect: ProjectServiceEffect<unknown>,
  tag: ProjectServiceError["_tag"]
) {
  return Effect.gen(function* () {
    const error = yield* Effect.flip(effect)

    assert.strictEqual(error._tag, tag)
  })
}

function createProjectEventsStub(overrides: Partial<ProjectEvents> = {}): ProjectEvents {
  return {
    publishProjectCreatedEffect:
      overrides.publishProjectCreatedEffect ??
      vi.fn<ProjectEvents["publishProjectCreatedEffect"]>(() => Effect.void),
  }
}

function createProjectAuditService(): AuditService {
  const repository = createMemoryAuditEventRepository()

  return createAuditService({
    createId: () => "audit_project_created",
    getRepository: () => repository,
    now: () => auditTestDate,
  })
}

function createAuditServiceStub(overrides: Partial<AuditService> = {}): AuditService {
  const audit = createProjectAuditService()

  return {
    checkHealthEffect: overrides.checkHealthEffect ?? audit.checkHealthEffect,
    getResourceTimelineEffect:
      overrides.getResourceTimelineEffect ?? audit.getResourceTimelineEffect,
    listAuditEventsEffect: overrides.listAuditEventsEffect ?? audit.listAuditEventsEffect,
    recordAuditEventEffect: overrides.recordAuditEventEffect ?? audit.recordAuditEventEffect,
  }
}
