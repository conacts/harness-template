import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { agentWorkflowSurfaceIdCatalog } from "../../packages/agents/src/action-surfaces.js"
import { aiSdkSurfaceMethodCatalog } from "../../packages/ai/src/action-surfaces.js"
import { normalizeActionCoverageCatalog } from "../../packages/actions/src/catalog.js"
import type {
  ActionCoverageCatalog,
  ActionIntentionalCliAbsence,
} from "../../packages/actions/src/coverage.js"
import { exportToolDescriptors } from "../../packages/exports/src/tools/index.js"

const repositoryJourneyCoverageByOwner = [
  {
    journeyIds: ["organizations.onboarding"],
    owner: "@repo/auth",
  },
  {
    journeyIds: ["dashboard.organization-overview"],
    owner: "@repo/api",
  },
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
  { owner: "@repo/api", tag: "Dashboard" },
  { owner: "@repo/agents", tag: "Agents" },
  { owner: "@repo/ai", tag: "AI" },
  { owner: "@repo/chat", tag: "Chats" },
  { owner: "@repo/connectors", tag: "Connectors" },
  { owner: "@repo/documents", tag: "Documents" },
  { owner: "@repo/evidence", tag: "Evidence" },
  { owner: "@repo/exports", tag: "Exports" },
  { owner: "@repo/payments", tag: "Payments" },
  { owner: "@repo/workspaces", tag: "Workspaces" },
  // Generator insertion point: required API coverage tags.
] as const

export function createRepositoryActionCoverageCatalog(): ActionCoverageCatalog {
  const openApiDocument = readOpenApiDocument()
  const cliCoverageByOwner = collectCliCoverageByOwner()

  return normalizeActionCoverageCatalog({
    apiOperationIds: collectOpenApiOperationIds(openApiDocument),
    cliCommands: cliCoverageByOwner.flatMap(({ commands }) => commands),
    intentionalCliAbsences: collectIntentionalCliAbsences(),
    journeyIds: repositoryJourneyCoverageByOwner.flatMap(({ journeyIds }) => journeyIds),
    requiredApiOperationIdsByOwner: repositoryRequiredApiCoverageTags.map(({ owner, tag }) => ({
      operationIds: collectOpenApiOperationIdsByTag(openApiDocument, tag),
      owner,
    })),
    requiredCliCommandsByOwner: cliCoverageByOwner,
    requiredJourneyIdsByOwner: repositoryJourneyCoverageByOwner,
    sdkMethods: aiSdkSurfaceMethodCatalog,
    tools: exportToolDescriptors.map((tool) => ({
      id: tool.id,
      toolName: tool.toolName,
    })),
    workflowIds: agentWorkflowSurfaceIdCatalog,
  })
}

function collectIntentionalCliAbsences(): ActionIntentionalCliAbsence[] {
  const classification = parseJsonFile(
    new URL("../../repository.classification.json", import.meta.url)
  )

  if (!isRecord(classification) || !Array.isArray(classification.workspaces)) {
    throw new Error("Repository classification did not return a workspaces array.")
  }

  return classification.workspaces.flatMap((value) => {
    if (
      !isRecord(value) ||
      value.classificationStatus !== "classified" ||
      !Array.isArray(value.intentionallyAbsentSurfaces) ||
      !value.intentionallyAbsentSurfaces.includes("cli")
    ) {
      return []
    }

    if (typeof value.workspace !== "string" || !Array.isArray(value.exceptions)) {
      throw new Error("CLI absence classification is missing its workspace or exceptions.")
    }

    const absenceException = findRecordByCode(value.exceptions, "allow-cli-absence")

    if (
      !isRecord(absenceException) ||
      typeof absenceException.reason !== "string" ||
      absenceException.reason.length === 0
    ) {
      throw new Error(
        `CLI absence classification for ${value.workspace} is missing an allow-cli-absence reason.`
      )
    }

    return [
      {
        owner: readWorkspacePackageName(value.workspace),
        reason: absenceException.reason,
      },
    ]
  })
}

function readWorkspacePackageName(workspace: string): string {
  const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url))
  const packageJson = parseJsonFile(
    pathToFileURL(path.join(repositoryRoot, workspace, "package.json"))
  )

  if (!isRecord(packageJson) || typeof packageJson.name !== "string") {
    throw new Error(`CLI absence workspace ${workspace} is missing a package name.`)
  }

  return packageJson.name
}

function collectCliCoverageByOwner(): Array<{ commands: string[]; owner: string }> {
  const commandsByOwner = new Map<string, string[]>()
  const commandCatalog = readCliCommandCatalog()

  for (const entry of commandCatalog) {
    if (entry.scope !== "product") {
      continue
    }

    const commands = commandsByOwner.get(entry.owner) ?? []
    commands.push(entry.command)
    commandsByOwner.set(entry.owner, commands)
  }

  return [...commandsByOwner.entries()].map(([owner, commands]) => ({ commands, owner }))
}

function readCliCommandCatalog(): CliCommandCatalogEntry[] {
  const cliDirectory = fileURLToPath(new URL("../../apps/cli/", import.meta.url))
  const output = execFileSync(
    "pnpm",
    [
      "--silent",
      "--dir",
      cliDirectory,
      "exec",
      "node",
      "--import",
      "tsx",
      "src/command-catalog.ts",
    ],
    {
      encoding: "utf8",
      maxBuffer: 1024 * 1024,
    }
  )
  const value: unknown = JSON.parse(output)

  if (!isRecord(value) || !Array.isArray(value.commands)) {
    throw new Error("CLI command catalog did not return a commands array.")
  }

  return value.commands.map(parseCliCommandCatalogEntry)
}

function parseCliCommandCatalogEntry(value: unknown): CliCommandCatalogEntry {
  if (!isRecord(value) || typeof value.command !== "string" || typeof value.scope !== "string") {
    throw new Error("CLI command catalog returned an invalid command entry.")
  }

  if (value.scope === "product") {
    if (typeof value.owner !== "string") {
      throw new Error(`Product CLI command ${value.command} is missing its package owner.`)
    }

    return { command: value.command, owner: value.owner, scope: "product" }
  }

  if (!isNonProductCliCommandScope(value.scope)) {
    throw new Error(`CLI command ${value.command} has an unknown scope: ${value.scope}.`)
  }

  return {
    command: value.command,
    scope: value.scope,
  }
}

type NonProductCliCommandScope = "auth-local" | "out-of-action-scope" | "system"

type CliCommandCatalogEntry =
  | { readonly command: string; readonly owner: string; readonly scope: "product" }
  | { readonly command: string; readonly scope: NonProductCliCommandScope }

function isNonProductCliCommandScope(value: unknown): value is NonProductCliCommandScope {
  return value === "auth-local" || value === "out-of-action-scope" || value === "system"
}

function findRecordByCode(
  values: readonly unknown[],
  code: string
): Record<string, unknown> | undefined {
  for (const value of values) {
    if (isRecord(value) && value.code === code) {
      return value
    }
  }
  return undefined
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
