import { assert, describe, it } from "@effect/vitest"
import { AccessDeniedError } from "@repo/access"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext, UserActorContext } from "@repo/auth"
import {
  WorkspaceOrganizationForbiddenError,
  WorkspaceRepositoryError,
  type WorkspacesService,
  type WorkspaceServiceError,
} from "@repo/workspaces"
import { buildWorkspaceRecord } from "@repo/workspaces/testing"
import { Effect } from "effect"
import { vi } from "vitest"

import { DashboardOrganizationRequiredError, DashboardReadError } from "./errors.js"
import { createDashboardService } from "./service.js"

const sessionActor = {
  actorType: "user",
  membership: { id: "member_123", role: "admin" },
  organizationId: "org_123",
  permissions: {
    organization: ["read"],
    workspace: ["read"],
  },
  userId: "user_123",
} satisfies UserActorContext

describe("dashboard service", () => {
  it.effect("composes organization-scoped workspaces and recent audit activity", () =>
    Effect.gen(function* () {
      const workspaces = createWorkspacesServiceStub({
        workspaces: [
          buildWorkspaceRecord({ id: "workspace_1", name: "One", organizationId: "org_123" }),
          buildWorkspaceRecord({ id: "workspace_2", name: "Two", organizationId: "org_123" }),
          buildWorkspaceRecord({ id: "workspace_3", name: "Three", organizationId: "org_123" }),
          buildWorkspaceRecord({ id: "workspace_4", name: "Four", organizationId: "org_123" }),
        ],
      })
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: () => "audit_123",
        getRepository: () => auditRepository,
        now: () => new Date("2026-07-19T00:00:00.000Z"),
      })

      yield* audit.recordAuditEventEffect({
        action: "workspace.created",
        actor: { id: "user_123", type: "user" },
        organizationId: "org_123",
        outcome: "success",
        resource: { id: "workspace_1", type: "workspace" },
      })

      const dashboard = yield* createDashboardService({ audit, workspaces }).getDashboardEffect(
        sessionActor
      )

      assert.strictEqual(dashboard.organizationId, "org_123")
      assert.strictEqual(dashboard.membershipRole, "admin")
      assert.strictEqual(dashboard.setupState, "workspace_ready")
      assert.strictEqual(dashboard.workspaces.total, 4)
      assert.deepStrictEqual(
        dashboard.workspaces.recent.map((workspace) => workspace.id),
        ["workspace_1", "workspace_2", "workspace_3"]
      )
      assert.deepStrictEqual(dashboard.recentActivity, [
        {
          action: "workspace.created",
          id: "audit_123",
          occurredAt: "2026-07-19T00:00:00.000Z",
          outcome: "success",
          resourceId: "workspace_1",
          resourceType: "workspace",
        },
      ])
      const calls = vi.mocked(workspaces.getWorkspaceSummaryEffect).mock.calls

      assert.strictEqual(calls.length, 1)
      assert.strictEqual(calls[0]?.[0].actorId, "user_123")
      assert.strictEqual(calls[0]?.[0].actorType, "user")
      assert.strictEqual(calls[0]?.[0].organizationId, "org_123")
      assert.deepStrictEqual(calls[0]?.[1], {})
    })
  )

  it.effect("returns an honest zero-data setup state", () =>
    Effect.gen(function* () {
      const dashboard = yield* createDashboardService({
        audit: createAuditService({ getRepository: () => createMemoryAuditEventRepository() }),
        workspaces: createWorkspacesServiceStub(),
      }).getDashboardEffect(sessionActor)

      assert.strictEqual(dashboard.setupState, "needs_workspace")
      assert.deepStrictEqual(dashboard.workspaces, { recent: [], total: 0 })
      assert.deepStrictEqual(dashboard.recentActivity, [])
    })
  )

  it.effect("fails closed when the actor has no organization", () =>
    Effect.gen(function* () {
      const actor = {
        actorType: "api_key",
        apiKeyId: "key_123",
        configId: "org_test",
        environment: "test",
        organizationId: null,
        permissions: { organization: ["read"], workspace: ["read"] },
      } satisfies ApiActorContext
      const error = yield* Effect.flip(
        createDashboardService({
          audit: createAuditService({ getRepository: () => createMemoryAuditEventRepository() }),
          workspaces: createWorkspacesServiceStub(),
        }).getDashboardEffect(actor)
      )

      assert.instanceOf(error, DashboardOrganizationRequiredError)
    })
  )

  it.effect("denies a missing declared grant before reading dashboard dependencies", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const getAuditRepository = vi.fn<() => typeof auditRepository>(() => auditRepository)
      const workspaces = createWorkspacesServiceStub()
      const actor = {
        ...sessionActor,
        permissions: { workspace: ["read"] },
      } satisfies UserActorContext

      const error = yield* Effect.flip(
        createDashboardService({
          audit: createAuditService({ getRepository: getAuditRepository }),
          workspaces,
        }).getDashboardEffect(actor)
      )

      assert.instanceOf(error, AccessDeniedError)
      assert.strictEqual(error.reasonCode, "permission_missing")
      assert.strictEqual(
        error.safeSummary,
        "Actor is missing required permission organization:read."
      )
      assert.strictEqual(vi.mocked(workspaces.getWorkspaceSummaryEffect).mock.calls.length, 0)
      assert.strictEqual(getAuditRepository.mock.calls.length, 0)
    })
  )

  it.effect("preserves workspace authorization failures and types dependency read failures", () =>
    Effect.gen(function* () {
      const workspaceError = new WorkspaceOrganizationForbiddenError({
        actorOrganizationId: "org_123",
        organizationId: "org_other",
      })
      const denied = yield* Effect.flip(
        createDashboardService({
          audit: createAuditService({ getRepository: () => createMemoryAuditEventRepository() }),
          workspaces: createWorkspacesServiceStub({ error: workspaceError }),
        }).getDashboardEffect(sessionActor)
      )
      const repositoryError = new WorkspaceRepositoryError({
        cause: new Error("workspace repository unavailable"),
        operation: "listWorkspaces",
      })
      const workspaceFailure = yield* Effect.flip(
        createDashboardService({
          audit: createAuditService({ getRepository: () => createMemoryAuditEventRepository() }),
          workspaces: createWorkspacesServiceStub({ error: repositoryError }),
        }).getDashboardEffect(sessionActor)
      )
      const auditFailure = yield* Effect.flip(
        createDashboardService({
          audit: createAuditService({
            getRepository: () => {
              throw new Error("audit unavailable")
            },
          }),
          workspaces: createWorkspacesServiceStub(),
        }).getDashboardEffect(sessionActor)
      )

      assert.strictEqual(denied, workspaceError)
      assert.instanceOf(workspaceFailure, DashboardReadError)
      assert.strictEqual(workspaceFailure.cause, repositoryError)
      assert.strictEqual(workspaceFailure.operation, "listWorkspaces")
      assert.instanceOf(auditFailure, DashboardReadError)
      assert.strictEqual(auditFailure.operation, "listRecentAuditEvents")
    })
  )
})

function createWorkspacesServiceStub(
  options: {
    readonly error?: WorkspaceServiceError
    readonly workspaces?: ReturnType<typeof buildWorkspaceRecord>[]
  } = {}
): WorkspacesService {
  const records = options.workspaces ?? []

  return {
    createWorkspaceEffect: vi.fn<WorkspacesService["createWorkspaceEffect"]>(() =>
      Effect.die("unused")
    ),
    deleteWorkspaceEffect: vi.fn<WorkspacesService["deleteWorkspaceEffect"]>(() =>
      Effect.die("unused")
    ),
    getWorkspaceEffect: vi.fn<WorkspacesService["getWorkspaceEffect"]>(() => Effect.die("unused")),
    getWorkspaceSummaryEffect: vi.fn<WorkspacesService["getWorkspaceSummaryEffect"]>(() =>
      options.error
        ? Effect.fail(options.error)
        : Effect.succeed({ workspaces: records.slice(0, 3), total: records.length })
    ),
    listWorkspacesEffect: vi.fn<WorkspacesService["listWorkspacesEffect"]>(() =>
      Effect.die("unused")
    ),
    updateWorkspaceEffect: vi.fn<WorkspacesService["updateWorkspaceEffect"]>(() =>
      Effect.die("unused")
    ),
  }
}
