import { readFileSync } from "node:fs"

import { agentWorkflowSurfaceIdCatalog } from "../../packages/agents/src/action-surfaces.js"
import { normalizeActionCoverageCatalog } from "../../packages/actions/src/catalog.js"
import type { ActionCoverageCatalog } from "../../packages/actions/src/coverage.js"
import { exportToolDescriptors } from "../../packages/exports/src/tools/index.js"

const repositoryCliCommands = [
  "chats add-participant",
  "chats archive",
  "chats attach-resource",
  "chats cancel-stream",
  "chats complete-stream",
  "chats create",
  "chats fail-stream",
  "chats get",
  "chats list",
  "chats list-messages",
  "chats post-message",
  "chats record-citation",
  "chats start-stream",
  "connectors artifacts fetch",
  "connectors artifacts materialize",
  "connectors connections create",
  "connectors connections get",
  "connectors connections health-check",
  "connectors connections list",
  "connectors resources list",
  "connectors sync start",
  "evidence attach-citation",
  "evidence create-claim",
  "evidence get-claim",
  "evidence get-claim-bundle",
  "evidence list-citations",
  "evidence list-claims",
  "evidence update-support-status",
  "exports complete",
  "exports create",
  "exports fail",
  "exports get",
  "exports list",
  "workspaces create",
  "workspaces delete",
  "workspaces get",
  "workspaces list",
  "workspaces update",
] as const

const repositoryJourneyIds = [
  "connectors.mock-materialization-evidence",
  "exports.agent-tool",
  "documents.uploaded-text",
  "exports.markdown",
  "exports.markdown-access-denied",
  // Generator insertion point: action journey ids.
] as const

const repositoryRequiredApiCoverageTags = [
  { owner: "@repo/agents", tag: "Agents" },
  { owner: "@repo/ai", tag: "AI" },
  { owner: "@repo/chat", tag: "Chats" },
  { owner: "@repo/connectors", tag: "Connectors" },
  { owner: "@repo/documents", tag: "Documents" },
  { owner: "@repo/evidence", tag: "Evidence" },
  { owner: "@repo/exports", tag: "Exports" },
  { owner: "@repo/payments", tag: "Payments" },
  { owner: "@repo/workspaces", tag: "Workspaces" },
] as const

export function createRepositoryActionCoverageCatalog(): ActionCoverageCatalog {
  const openApiDocument = readOpenApiDocument()

  return normalizeActionCoverageCatalog({
    apiOperationIds: collectOpenApiOperationIds(openApiDocument),
    cliCommands: repositoryCliCommands,
    journeyIds: repositoryJourneyIds,
    requiredApiOperationIdsByOwner: repositoryRequiredApiCoverageTags.map(({ owner, tag }) => ({
      operationIds: collectOpenApiOperationIdsByTag(openApiDocument, tag),
      owner,
    })),
    tools: exportToolDescriptors.map((tool) => ({
      id: tool.id,
      toolName: tool.toolName,
    })),
    workflowIds: agentWorkflowSurfaceIdCatalog,
  })
}

function readOpenApiDocument(): unknown {
  return parseJsonFile(new URL("../../packages/api-client/src/openapi.json", import.meta.url))
}

function collectOpenApiOperationIds(openApiDocument: unknown): string[] {
  const operationIds: string[] = []

  collectOperationIds(openApiDocument, operationIds)

  return operationIds
}

function collectOpenApiOperationIdsByTag(openApiDocument: unknown, tag: string): string[] {
  const operationIds: string[] = []

  collectOperationIdsByTag(openApiDocument, tag, operationIds)

  return operationIds
}

function parseJsonFile(fileUrl: URL): unknown {
  return JSON.parse(readFileSync(fileUrl, "utf8"))
}

function collectOperationIds(value: unknown, operationIds: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectOperationIds(item, operationIds)
    }

    return
  }

  if (!isRecord(value)) {
    return
  }

  const operationId = value.operationId

  if (typeof operationId === "string") {
    operationIds.push(operationId)
  }

  for (const nestedValue of Object.values(value)) {
    collectOperationIds(nestedValue, operationIds)
  }
}

function collectOperationIdsByTag(value: unknown, tag: string, operationIds: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectOperationIdsByTag(item, tag, operationIds)
    }

    return
  }

  if (!isRecord(value)) {
    return
  }

  const operationId = value.operationId
  const tags = value.tags

  if (typeof operationId === "string" && hasOpenApiTag(tags, tag)) {
    operationIds.push(operationId)
  }

  for (const nestedValue of Object.values(value)) {
    collectOperationIdsByTag(nestedValue, tag, operationIds)
  }
}

function hasOpenApiTag(tags: unknown, expectedTag: string): boolean {
  return Array.isArray(tags) && tags.some((tag) => tag === expectedTag)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
