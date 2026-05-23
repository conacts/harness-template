import { readFileSync } from "node:fs"

import { normalizeActionCoverageCatalog } from "../../packages/actions/src/catalog.js"
import type { ActionCoverageCatalog } from "../../packages/actions/src/coverage.js"

const repositoryCliCommands = [
  "workspaces create",
  "workspaces delete",
  "workspaces update",
] as const

const repositoryJourneyIds = [
  "documents.uploaded-text",
  // Generator insertion point: action journey ids.
] as const

export function createRepositoryActionCoverageCatalog(): ActionCoverageCatalog {
  return normalizeActionCoverageCatalog({
    apiOperationIds: readOpenApiOperationIds(),
    cliCommands: repositoryCliCommands,
    journeyIds: repositoryJourneyIds,
  })
}

function readOpenApiOperationIds(): string[] {
  const openApiDocument = parseJsonFile(
    new URL("../../packages/api-client/src/openapi.json", import.meta.url)
  )
  const operationIds: string[] = []

  collectOperationIds(openApiDocument, operationIds)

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
