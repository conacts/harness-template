import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { auditTestDate, createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { WorkspaceAuditRecordError } from "../errors.js"
import { buildWorkspaceActorContext, buildWorkspaceRecord } from "../testing/index.js"
import {
  recordWorkspaceCreatedAuditEffect,
  recordWorkspaceDeletedAuditEffect,
  recordWorkspaceUpdatedAuditEffect,
} from "./recorders.js"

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

  it.effect("records workspace.updated events", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const actor = buildWorkspaceActorContext()
      const workspace = buildWorkspaceRecord()

      const event = yield* recordWorkspaceUpdatedAuditEffect(audit, {
        actor,
        updatedFields: ["description", "name"],
        workspace,
      })

      assert.strictEqual(event.action, "workspace.updated")
      assert.strictEqual(event.message, "Workspace updated.")
      assert.deepStrictEqual(event.metadataJson, {
        actorConfigId: actor.configId,
        actorEnvironment: actor.environment,
        updatedFields: ["description", "name"],
        workspaceSlug: workspace.slug,
      })
      assert.strictEqual(event.resourceId, workspace.id)
      assert.strictEqual(event.resourceType, "workspace")
    })
  )

  it.effect("records workspace.deleted events", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const actor = buildWorkspaceActorContext()
      const workspace = buildWorkspaceRecord()

      const event = yield* recordWorkspaceDeletedAuditEffect(audit, {
        actor,
        workspace,
      })

      assert.strictEqual(event.action, "workspace.deleted")
      assert.strictEqual(event.message, "Workspace deleted.")
      assert.deepStrictEqual(event.metadataJson, {
        actorConfigId: actor.configId,
        actorEnvironment: actor.environment,
        workspaceSlug: workspace.slug,
      })
      assert.strictEqual(event.resourceId, workspace.id)
      assert.strictEqual(event.resourceType, "workspace")
    })
  )

  it.effect("omits undefined optional actor metadata", () =>
    Effect.gen(function* () {
      const audit = createWorkspaceAuditService()
      const actor = buildWorkspaceActorContext({
        configId: undefined,
        environment: undefined,
      })
      const workspace = buildWorkspaceRecord()

      const event = yield* recordWorkspaceCreatedAuditEffect(audit, {
        actor,
        workspace,
      })

      assert.deepStrictEqual(event.metadataJson, {
        workspaceSlug: workspace.slug,
      })
    })
  )

  it.effect("maps audit failures to workspace audit failures", () =>
    Effect.gen(function* () {
      const actor = buildWorkspaceActorContext()
      const workspace = buildWorkspaceRecord()
      const errors = yield* Effect.all([
        Effect.flip(
          recordWorkspaceCreatedAuditEffect(createFailingAuditService(), {
            actor,
            workspace,
          })
        ),
        Effect.flip(
          recordWorkspaceUpdatedAuditEffect(createFailingAuditService(), {
            actor,
            updatedFields: ["name"],
            workspace,
          })
        ),
        Effect.flip(
          recordWorkspaceDeletedAuditEffect(createFailingAuditService(), {
            actor,
            workspace,
          })
        ),
      ])

      for (const error of errors) {
        assert.ok(error instanceof WorkspaceAuditRecordError)
      }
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
