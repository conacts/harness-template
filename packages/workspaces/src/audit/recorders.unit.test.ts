import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { auditTestDate, createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { WorkspaceAuditRecordError } from "../errors.js"
import { buildWorkspaceActorContext, buildWorkspaceRecord } from "../testing/index.js"
import { recordWorkspaceCreatedAuditEffect } from "./recorders.js"

describe("workspace audit recorders", () => {
  it.effect("records workspace.created events", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const actor = buildWorkspaceActorContext()
      const workspace = buildWorkspaceRecord()

      const event = yield* recordWorkspaceCreatedAuditEffect(audit, {
        actor,
        workspace,
      })

      assert.deepStrictEqual(event, {
        action: "workspace.created",
        actorId: actor.actorId ?? null,
        actorType: actor.actorType,
        correlationId: null,
        createdAt: auditTestDate,
        id: "audit_workspace_created",
        idempotencyKey: null,
        message: "Workspace created.",
        metadataJson: {
          actorConfigId: actor.configId,
          actorEnvironment: actor.environment,
          workspaceSlug: workspace.slug,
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

  it.effect("maps audit failures to workspace audit failures", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        recordWorkspaceCreatedAuditEffect(createFailingAuditService(), {
          actor: buildWorkspaceActorContext(),
          workspace: buildWorkspaceRecord(),
        })
      )

      assert.ok(error instanceof WorkspaceAuditRecordError)
    })
  )
})

function createWorkspaceAuditService(): AuditService {
  return createAuditService({
    createId: () => "audit_workspace_created",
    getRepository: () => createMemoryAuditEventRepository(),
    now: () => auditTestDate,
  })
}

function createFailingAuditService(): AuditService {
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "organizationId",
        message: "Audit organizationId must be a non-empty string.",
      })
    )

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: fail,
    listAuditEventsEffect: fail,
    recordAuditEventEffect: fail,
  } satisfies AuditService
}
