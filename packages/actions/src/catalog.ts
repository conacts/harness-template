import type { ActionCoverageCatalog } from "./coverage.js"
import type { ActionToolLink } from "./vocabulary.js"

type OptionalStringCatalogKey =
  | "apiOperationIds"
  | "cliCommands"
  | "cronJobIds"
  | "harnessCommands"
  | "journeyIds"
  | "sdkMethods"
  | "toolIds"
  | "toolNames"
  | "workflowIds"

export function normalizeActionCoverageCatalog(
  catalog: ActionCoverageCatalog
): ActionCoverageCatalog {
  return {
    ...normalizeOptionalCatalogValues("apiOperationIds", catalog.apiOperationIds),
    ...normalizeOptionalCatalogValues("cliCommands", catalog.cliCommands),
    ...normalizeOptionalCatalogValues("cronJobIds", catalog.cronJobIds),
    ...normalizeOptionalCatalogValues("harnessCommands", catalog.harnessCommands),
    ...normalizeOptionalCatalogValues("journeyIds", catalog.journeyIds),
    ...normalizeRequiredApiOperationCoverage(catalog.requiredApiOperationIdsByOwner),
    ...normalizeOptionalCatalogValues("sdkMethods", catalog.sdkMethods),
    ...normalizeToolCatalog(catalog.tools),
    ...normalizeOptionalCatalogValues("toolIds", catalog.toolIds),
    ...normalizeOptionalCatalogValues("toolNames", catalog.toolNames),
    ...normalizeOptionalCatalogValues("workflowIds", catalog.workflowIds),
  }
}

function normalizeOptionalCatalogValues<TKey extends OptionalStringCatalogKey>(
  key: TKey,
  values: readonly string[] | undefined
): Pick<ActionCoverageCatalog, TKey> | object {
  if (values === undefined) {
    return {}
  }

  return {
    [key]: [...new Set(values)].sort(),
  }
}

function normalizeToolCatalog(
  values: ActionCoverageCatalog["tools"]
): Pick<ActionCoverageCatalog, "tools"> | object {
  if (values === undefined) {
    return {}
  }

  const toolsByReference = new Map<string, ActionToolLink>()

  for (const value of values) {
    toolsByReference.set(createToolReference(value), value)
  }

  return {
    tools: [...toolsByReference.values()].sort(compareToolLinks),
  }
}

function compareToolLinks(left: ActionToolLink, right: ActionToolLink): number {
  const idComparison = left.id.localeCompare(right.id)

  if (idComparison !== 0) {
    return idComparison
  }

  return left.toolName.localeCompare(right.toolName)
}

function createToolReference(tool: ActionToolLink): string {
  return `${tool.id}:${tool.toolName}`
}

function normalizeRequiredApiOperationCoverage(
  values: ActionCoverageCatalog["requiredApiOperationIdsByOwner"]
): Pick<ActionCoverageCatalog, "requiredApiOperationIdsByOwner"> | object {
  if (values === undefined) {
    return {}
  }

  const operationIdsByOwner = new Map<string, Set<string>>()

  for (const value of values) {
    const operationIds = getOrCreateOperationIds(operationIdsByOwner, value.owner)

    for (const operationId of value.operationIds) {
      operationIds.add(operationId)
    }
  }

  return {
    requiredApiOperationIdsByOwner: [...operationIdsByOwner.entries()]
      .map(([owner, operationIds]) => ({
        operationIds: [...operationIds].sort(),
        owner,
      }))
      .sort((left, right) => left.owner.localeCompare(right.owner)),
  }
}

function getOrCreateOperationIds(
  operationIdsByOwner: Map<string, Set<string>>,
  owner: string
): Set<string> {
  const existing = operationIdsByOwner.get(owner)

  if (existing !== undefined) {
    return existing
  }

  const operationIds = new Set<string>()
  operationIdsByOwner.set(owner, operationIds)
  return operationIds
}
