import { assert, describe, it } from "@effect/vitest"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { describeTool, executeToolEffect, type ToolExecutionContext } from "@repo/tools"
import { toAiSdkTool } from "@repo/tools/ai-sdk"
import { Effect } from "effect"

import { exportAuditActions } from "../audit/index.js"
import { createMemoryExportsRepository } from "../repository/index.js"
import { createExportSourceResourceValidator, createExportsService } from "../service/index.js"
import { createFakeExportStorageService } from "../testing/index.js"
import {
  createMarkdownExportToolDefinition,
  createRegisteredMarkdownExportTool,
} from "./create-markdown-export.js"

const toolContext = {
  actor: {
    id: "agent_1",
    type: "agent",
  },
  agentRunId: "agent_run_1",
  authorization: {
    actor: {
      agentProfileId: "agent_1",
      agentRunId: "agent_run_1",
      organizationId: "org_1",
      type: "agent",
      workspaceId: null,
    },
    allowedActionIds: ["exports.create"],
    permissionGrants: [{ permissions: ["create"], resource: "export_artifact" }],
  },
  chatId: "chat_1",
  correlationId: "corr_export_tool",
  idempotencyKey: "idem_export_tool",
  messageId: "message_1",
  organizationId: "org_1",
  requestId: "req_export_tool",
  workspaceId: null,
  workflowRunId: "workflow_run_1",
} satisfies ToolExecutionContext

const markdownToolInput = {
  body: "## Claim\n\nSupported.",
  sourceResource: {
    id: "claim_1",
    type: "evidence.claim",
  },
  title: "Evidence Packet",
}

describe("createMarkdownExportToolDefinition", () => {
  it.effect("exposes the stable exports markdown tool descriptor", () =>
    Effect.sync(() => {
      const { service } = createTestExportsService()
      const tool = createMarkdownExportToolDefinition(service)

      assert.deepStrictEqual(describeTool(tool), {
        description: "Create a Markdown export artifact from prepared product content.",
        id: "exports.create_markdown",
        needsApproval: false,
        requiredActionIds: ["exports.create"],
        requiredPermissions: [
          {
            permissions: ["create"],
            resource: "export_artifact",
          },
        ],
        strict: true,
        toolName: "exports_create_markdown",
      })
    })
  )

  it.effect("creates a completed markdown export through direct Effect execution", () =>
    Effect.gen(function* () {
      const { audit, service } = createTestExportsService()
      const tool = createMarkdownExportToolDefinition(service)
      const output = yield* executeToolEffect(tool, {
        context: toolContext,
        input: markdownToolInput,
      })
      const exportArtifact = yield* service.getExportEffect({
        authorization: createTestReadAuthorization(),
        exportArtifactId: output.exportArtifactId,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_1",
      })

      assert.deepStrictEqual(output, {
        byteSize: 40,
        checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
        exportArtifactId: "export_artifact_1",
        fileName: "evidence-packet.md",
        format: "markdown",
        mimeType: "text/markdown",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        status: "completed",
        storageObjectId: "obj_export_1",
        title: "Evidence Packet",
        workspaceId: null,
      })
      assert.deepStrictEqual(exportArtifact.metadataJson, {
        toolId: "exports.create_markdown",
        toolName: "exports_create_markdown",
      })
      assert.deepStrictEqual(
        auditEvents
          .map((event) => ({
            action: event.action,
            actorId: event.actorId,
            actorType: event.actorType,
            correlationId: event.correlationId,
            workflowRunId: event.workflowRunId,
          }))
          .sort((left, right) => left.action.localeCompare(right.action)),
        [
          {
            action: exportAuditActions.completed,
            actorId: "agent_1",
            actorType: "ai",
            correlationId: "corr_export_tool",
            workflowRunId: "workflow_run_1",
          },
          {
            action: exportAuditActions.created,
            actorId: "agent_1",
            actorType: "ai",
            correlationId: "corr_export_tool",
            workflowRunId: "workflow_run_1",
          },
        ]
      )
    })
  )

  it.effect("denies direct tool execution before export state or audit writes", () =>
    Effect.gen(function* () {
      const { audit, service } = createTestExportsService()
      const tool = createMarkdownExportToolDefinition(service)
      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: {
            ...toolContext,
            actor: undefined,
            authorization: null,
          },
          input: markdownToolInput,
        })
      )
      const exports = yield* service.listExportsEffect({
        authorization: createTestReadAuthorization(),
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_1",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      assert.deepStrictEqual(exports, [])
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("denies agent tool execution without a verified authorization handoff", () =>
    Effect.gen(function* () {
      const { audit, service } = createTestExportsService()
      const tool = createMarkdownExportToolDefinition(service)
      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: {
            ...toolContext,
            authorization: null,
          },
          input: markdownToolInput,
        })
      )
      const exports = yield* service.listExportsEffect({
        authorization: createTestReadAuthorization(),
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_1",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      assert.deepStrictEqual(exports, [])
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("rejects foreign owner resources through the tool boundary without writes", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const repository = createMemoryExportsRepository()
      const storage = createFakeExportStorageService()
      const audit = createAuditService({ getRepository: () => auditRepository })
      const service = createExportsService({
        audit,
        getRepository: () => repository,
        persistenceMode: "direct",
        sourceResources: createExportSourceResourceValidator({
          evidenceClaim: () => Effect.succeed(null),
        }),
        storage,
      })
      const tool = createMarkdownExportToolDefinition(service)
      const error = yield* Effect.flip(
        executeToolEffect(tool, {
          context: toolContext,
          input: {
            ...markdownToolInput,
            sourceResource: { id: "eclaim_foreign", type: "evidence_claim" },
          },
        })
      )
      const records = yield* repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({ organizationId: "org_1" })
      const storageObjects = yield* storage.listStorageObjectsEffect({
        owner: { organizationId: "org_1", type: "organization" },
      })

      assert.strictEqual(error._tag, "ExportSourceResourceNotFoundError")
      assert.deepStrictEqual(records, [])
      assert.deepStrictEqual(auditEvents, [])
      assert.deepStrictEqual(storageObjects, [])
    })
  )

  it.effect("can be registered with the generic tools service primitive", () =>
    Effect.gen(function* () {
      const { service } = createTestExportsService()
      const tool = createRegisteredMarkdownExportTool(service)
      const output = yield* tool.executeEffect({
        context: toolContext,
        input: markdownToolInput,
      })

      assert.deepStrictEqual(tool.descriptor, {
        description: "Create a Markdown export artifact from prepared product content.",
        id: "exports.create_markdown",
        needsApproval: false,
        requiredActionIds: ["exports.create"],
        requiredPermissions: [
          {
            permissions: ["create"],
            resource: "export_artifact",
          },
        ],
        strict: true,
        toolName: "exports_create_markdown",
      })
      assert.deepStrictEqual(output, {
        byteSize: 40,
        checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
        exportArtifactId: "export_artifact_1",
        fileName: "evidence-packet.md",
        format: "markdown",
        mimeType: "text/markdown",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        status: "completed",
        storageObjectId: "obj_export_1",
        title: "Evidence Packet",
        workspaceId: null,
      })
    })
  )

  it.effect("adapts to an executable AI SDK tool", () =>
    Effect.gen(function* () {
      const { service } = createTestExportsService()
      const tool = createMarkdownExportToolDefinition(service)
      const aiTool = toAiSdkTool(tool, {
        getExecutionContext: () => toolContext,
      })
      const execute = aiTool.execute

      assert.ok(execute)
      assert.strictEqual(aiTool.strict, true)
      assert.ok(!("needsApproval" in aiTool))

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(markdownToolInput, {
            context: toolContext,
            messages: [],
            toolCallId: "tool_call_export_1",
          })
        )
      )

      assert.ok(!isAsyncIterable(output))
      assert.strictEqual(output.exportArtifactId, "export_artifact_1")
      assert.strictEqual(output.storageObjectId, "obj_export_1")
    })
  )
})

function createTestExportsService() {
  const auditRepository = createMemoryAuditEventRepository()
  const repository = createMemoryExportsRepository()
  const audit = createAuditService({
    createId: createIdSequence(["audit_1", "audit_2", "audit_3"]),
    getRepository: () => auditRepository,
  })
  const service = createExportsService({
    audit,
    createId: () => "export_artifact_1",
    getRepository: () => repository,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
    persistenceMode: "direct",
    storage: createFakeExportStorageService(),
  })

  return {
    audit,
    service,
  }
}

function createTestReadAuthorization() {
  return {
    actor: {
      apiKeyId: "key_1",
      configId: "org_test",
      environment: "test",
      organizationId: "org_1",
      type: "api_key",
    },
    permissionGrants: [
      {
        permissions: ["read"],
        resource: "export_artifact",
      },
    ],
  } as const
}

function createIdSequence(values: readonly string[]): () => string {
  let index = 0

  return () => values[index++] ?? "id_overflow"
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    Symbol.asyncIterator in value
  )
}
