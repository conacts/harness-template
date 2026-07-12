import { readFileSync } from "node:fs"

import { agentWorkflowSurfaceIdCatalog } from "../../packages/agents/src/action-surfaces.js"
import { aiSdkSurfaceMethodCatalog } from "../../packages/ai/src/action-surfaces.js"
import { normalizeActionCoverageCatalog } from "../../packages/actions/src/catalog.js"
import type { ActionCoverageCatalog } from "../../packages/actions/src/coverage.js"
import { exportToolDescriptors } from "../../packages/exports/src/tools/index.js"

const repositoryCliCommandCoverageByOwner = [
  {
    commands: [
      "agents cancel-run",
      "agents complete-run",
      "agents create-profile",
      "agents fail-run",
      "agents get-run",
      "agents list-runs",
      "agents record-artifact",
      "agents record-step",
      "agents record-tool-invocation",
      "agents request-approval",
      "agents request-tool-approval",
      "agents resolve-approval",
      "agents start-run",
    ],
    owner: "@repo/agents",
  },
  {
    commands: [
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
    ],
    owner: "@repo/chat",
  },
  {
    commands: [
      "connectors artifacts fetch",
      "connectors artifacts materialize",
      "connectors connections create",
      "connectors connections get",
      "connectors connections health-check",
      "connectors connections list",
      "connectors resources list",
      "connectors sync start",
    ],
    owner: "@repo/connectors",
  },
  {
    commands: [
      "documents create",
      "documents create-text-version",
      "documents create-uploaded-text-version",
      "documents finalize-uploaded-text-version",
      "documents list-chunks",
      "documents parse-text-version",
      "documents parse-uploaded-text-version",
      "documents reserve-text-upload",
    ],
    owner: "@repo/documents",
  },
  {
    commands: [
      "evidence attach-citation",
      "evidence create-claim",
      "evidence get-claim",
      "evidence get-claim-bundle",
      "evidence list-citations",
      "evidence list-claims",
      "evidence update-support-status",
    ],
    owner: "@repo/evidence",
  },
  {
    commands: ["exports complete", "exports create", "exports fail", "exports get", "exports list"],
    owner: "@repo/exports",
  },
  {
    commands: [
      "workspaces create",
      "workspaces delete",
      "workspaces get",
      "workspaces list",
      "workspaces update",
    ],
    owner: "@repo/workspaces",
  },
] as const

const repositoryJourneyCoverageByOwner = [
  {
    journeyIds: ["connectors.mock-materialization-evidence"],
    owner: "@repo/connectors",
  },
  {
    journeyIds: ["documents.uploaded-text"],
    owner: "@repo/documents",
  },
  {
    journeyIds: ["exports.agent-tool", "exports.markdown", "exports.markdown-access-denied"],
    owner: "@repo/exports",
  },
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
    cliCommands: repositoryCliCommandCoverageByOwner.flatMap(({ commands }) => commands),
    journeyIds: repositoryJourneyCoverageByOwner.flatMap(({ journeyIds }) => journeyIds),
    requiredApiOperationIdsByOwner: repositoryRequiredApiCoverageTags.map(({ owner, tag }) => ({
      operationIds: collectOpenApiOperationIdsByTag(openApiDocument, tag),
      owner,
    })),
    requiredCliCommandsByOwner: repositoryCliCommandCoverageByOwner,
    requiredJourneyIdsByOwner: repositoryJourneyCoverageByOwner,
    sdkMethods: aiSdkSurfaceMethodCatalog,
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
