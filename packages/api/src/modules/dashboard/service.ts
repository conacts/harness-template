import {
  auditOutcomes,
  createAuditService,
  type AuditOutcome,
  type AuditService,
} from "@repo/audit"
import type { ProductActorContext } from "@repo/auth"
import {
  createWorkspacesService,
  type WorkspacesService,
  type WorkspaceServiceError,
} from "@repo/workspaces"
import { Effect } from "effect"

import { createWorkspaceActorContext } from "../workspaces/index.js"
import { requireDashboardActionAccessEffect } from "./access.js"
import {
  DashboardOrganizationRequiredError,
  DashboardReadError,
  type DashboardServiceError,
} from "./errors.js"
import type { DashboardResponse } from "./schemas.js"

export type DashboardServiceEffect<T> = Effect.Effect<T, DashboardServiceError>

export type DashboardService = {
  readonly getDashboardEffect: (
    actor: ProductActorContext
  ) => DashboardServiceEffect<DashboardResponse>
}

export type CreateDashboardServiceOptions = {
  readonly audit?: AuditService
  readonly workspaces?: WorkspacesService
}

export function createDashboardService(
  options: CreateDashboardServiceOptions = {}
): DashboardService {
  const audit = options.audit ?? createAuditService()
  const workspaces = options.workspaces ?? createWorkspacesService()

  return {
    getDashboardEffect: (actor) => getDashboardEffect(actor, { audit, workspaces }),
  }
}

const getDashboardEffect = Effect.fn("api.dashboard.service.get")(function* (
  actor: ProductActorContext,
  dependencies: { readonly audit: AuditService; readonly workspaces: WorkspacesService }
) {
  if (actor.organizationId === null || actor.organizationId.length === 0) {
    return yield* Effect.fail(new DashboardOrganizationRequiredError())
  }

  const organizationId = actor.organizationId
  const workspaceActor = createWorkspaceActorContext(actor)

  yield* requireDashboardActionAccessEffect({
    actionId: "dashboard.read",
    authorization: workspaceActor.authorization,
    organizationId,
  })

  const workspaceResult = yield* dependencies.workspaces
    .getWorkspaceSummaryEffect(workspaceActor, {})
    .pipe(
      Effect.mapError((cause) =>
        isWorkspaceAuthorizationError(cause)
          ? cause
          : new DashboardReadError({ cause, operation: "listWorkspaces" })
      )
    )
  const recentActivity = yield* dependencies.audit
    .listAuditEventsEffect({
      limit: 5,
      organizationId,
    })
    .pipe(
      Effect.mapError(
        (cause) => new DashboardReadError({ cause, operation: "listRecentAuditEvents" })
      )
    )
  const serializedRecentActivity = yield* Effect.forEach(recentActivity, (event) =>
    Effect.gen(function* () {
      const outcome = yield* parseAuditOutcomeEffect(event.outcome)

      return {
        action: event.action,
        id: event.id,
        occurredAt: event.occurredAt.toISOString(),
        outcome,
        resourceId: event.resourceId,
        resourceType: event.resourceType,
      }
    })
  )

  return {
    membershipRole: actor.actorType === "user" ? actor.membership.role : null,
    organizationId,
    recentActivity: serializedRecentActivity,
    setupState: workspaceResult.total === 0 ? "needs_workspace" : "workspace_ready",
    workspaces: {
      recent: workspaceResult.workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        updatedAt: workspace.updatedAt.toISOString(),
      })),
      total: workspaceResult.total,
    },
  } satisfies DashboardResponse
})

type WorkspaceAuthorizationError = Extract<
  WorkspaceServiceError,
  {
    readonly _tag:
      | "AccessDeniedError"
      | "AccessInputError"
      | "WorkspaceOrganizationForbiddenError"
      | "WorkspaceOrganizationRequiredError"
  }
>

function isWorkspaceAuthorizationError(
  error: WorkspaceServiceError
): error is WorkspaceAuthorizationError {
  return (
    error._tag === "AccessDeniedError" ||
    error._tag === "AccessInputError" ||
    error._tag === "WorkspaceOrganizationForbiddenError" ||
    error._tag === "WorkspaceOrganizationRequiredError"
  )
}

const parseAuditOutcomeEffect = Effect.fn("api.dashboard.service.parseAuditOutcome")(function* (
  outcome: string
) {
  if (!isAuditOutcome(outcome)) {
    return yield* Effect.fail(
      new DashboardReadError({
        cause: new Error("Audit event has an unsupported outcome."),
        operation: "serializeRecentAuditEvents",
      })
    )
  }

  return outcome
})

function isAuditOutcome(value: string): value is AuditOutcome {
  return auditOutcomes.some((outcome) => outcome === value)
}
