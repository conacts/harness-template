import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  actionAuditOutcomes,
  actionJourneyModes,
  actionKinds,
  actionSurfaces,
  actionVisibilities,
  type ActionAuditExpectation,
  type ActionAuditOutcome,
  type ActionApiSurfaceReference,
  type ActionCliSurfaceReference,
  type ActionCronSurfaceReference,
  type ActionHarnessSurfaceReference,
  type ActionId,
  type ActionJourneyRequirement,
  type ActionKind,
  type ActionOwner,
  type ActionPermissionRequirement,
  type ActionSdkSurfaceReference,
  type ActionSurface,
  type ActionSurfaceReference,
  type ActionStructuredSurfaceReference,
  type ActionToolSurfaceReference,
  type ActionToolLink,
  type ActionVisibility,
  type ActionWorkflowSurfaceReference,
} from "./index.js"

describe("action vocabulary", () => {
  it.effect("declares the stable action kind vocabulary", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(actionKinds, ["query", "mutation", "workflow", "system"])

      const kind: ActionKind = "mutation"

      assert.strictEqual(kind, "mutation")
    })
  )

  it.effect("declares the stable action surface vocabulary", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(actionSurfaces, [
        "api",
        "cli",
        "sdk",
        "harness",
        "tool",
        "workflow",
        "cron",
      ])

      const surface: ActionSurface = "tool"
      const apiSurface: ActionApiSurfaceReference = {
        operationId: "createDocument",
        type: "api",
      }
      const cliSurface: ActionCliSurfaceReference = {
        command: "documents create",
        type: "cli",
      }
      const sdkSurface: ActionSdkSurfaceReference = {
        method: "documents.create",
        type: "sdk",
      }
      const harnessSurface: ActionHarnessSurfaceReference = {
        command: "documents create",
        type: "harness",
      }
      const toolSurface: ActionToolSurfaceReference = {
        id: "documents.create",
        toolName: "documents_create",
        type: "tool",
      }
      const workflowSurface: ActionWorkflowSurfaceReference = {
        type: "workflow",
        workflowId: "documents.parse-text",
      }
      const cronSurface: ActionCronSurfaceReference = {
        jobId: "documents-cleanup",
        type: "cron",
      }
      const structuredSurface: ActionStructuredSurfaceReference = apiSurface
      const surfaceReference: ActionSurfaceReference = structuredSurface

      assert.strictEqual(surface, "tool")
      assert.deepStrictEqual(surfaceReference, {
        operationId: "createDocument",
        type: "api",
      })
      assert.deepStrictEqual(cliSurface, {
        command: "documents create",
        type: "cli",
      })
      assert.deepStrictEqual(sdkSurface, {
        method: "documents.create",
        type: "sdk",
      })
      assert.deepStrictEqual(harnessSurface, {
        command: "documents create",
        type: "harness",
      })
      assert.deepStrictEqual(toolSurface, {
        id: "documents.create",
        toolName: "documents_create",
        type: "tool",
      })
      assert.deepStrictEqual(workflowSurface, {
        type: "workflow",
        workflowId: "documents.parse-text",
      })
      assert.deepStrictEqual(cronSurface, {
        jobId: "documents-cleanup",
        type: "cron",
      })
    })
  )

  it.effect("declares the stable action visibility vocabulary", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(actionVisibilities, ["public", "internal"])

      const visibility: ActionVisibility = "public"

      assert.strictEqual(visibility, "public")
    })
  )

  it.effect("declares permission, audit, and journey requirement shapes", () =>
    Effect.sync(() => {
      const actionId: ActionId = "documents.version.parse_text"
      const owner: ActionOwner = "@repo/documents"
      const permission: ActionPermissionRequirement = {
        permissions: ["write"],
        resource: "organization",
      }
      const auditOutcome: ActionAuditOutcome = "success"
      const audit: ActionAuditExpectation = {
        action: "document.parse.completed",
        outcomes: [auditOutcome],
        resourceType: "document_parse_run",
      }
      const journey: ActionJourneyRequirement = {
        journeyId: "documents.parse-text",
        mode: "api-in-process",
      }
      const tool: ActionToolLink = {
        id: "documents.parse",
        toolName: "documents_parse",
      }

      assert.deepStrictEqual(actionAuditOutcomes, ["success", "failure", "denied", "skipped"])
      assert.deepStrictEqual(actionJourneyModes, [
        "service",
        "api-in-process",
        "api-live",
        "cli",
        "sdk",
      ])
      assert.strictEqual(actionId, "documents.version.parse_text")
      assert.strictEqual(owner, "@repo/documents")
      assert.deepStrictEqual(permission, {
        permissions: ["write"],
        resource: "organization",
      })
      assert.deepStrictEqual(audit, {
        action: "document.parse.completed",
        outcomes: ["success"],
        resourceType: "document_parse_run",
      })
      assert.deepStrictEqual(journey, {
        journeyId: "documents.parse-text",
        mode: "api-in-process",
      })
      assert.deepStrictEqual(tool, {
        id: "documents.parse",
        toolName: "documents_parse",
      })
    })
  )
})
