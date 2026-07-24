import type { ActionCoverageCatalog, ActionIntentionalCliAbsence } from "./coverage.js"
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
    ...normalizeIntentionalCliAbsences(catalog.intentionalCliAbsences),
    ...normalizeOptionalCatalogValues("journeyIds", catalog.journeyIds),
    ...normalizeRequiredApiOperationCoverage(catalog.requiredApiOperationIdsByOwner),
    ...normalizeRequiredCliCommandCoverage(catalog.requiredCliCommandsByOwner),
    ...normalizeRequiredJourneyCoverage(catalog.requiredJourneyIdsByOwner),
    ...normalizeOptionalCatalogValues("sdkMethods", catalog.sdkMethods),
    ...normalizeToolCoverage(catalog),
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

function normalizeIntentionalCliAbsences(
  values: ActionCoverageCatalog["intentionalCliAbsences"]
): Pick<ActionCoverageCatalog, "intentionalCliAbsences"> | object {
  if (values === undefined) {
    return {}
  }

  const absencesByOwner = new Map<string, ActionIntentionalCliAbsence>()

  for (const value of values) {
    const existing = absencesByOwner.get(value.owner)

    if (existing !== undefined && existing.reason !== value.reason) {
      throw new Error(`Conflicting intentional CLI absence reasons for ${value.owner}.`)
    }

    absencesByOwner.set(value.owner, value)
  }

  return {
    intentionalCliAbsences: [...absencesByOwner.values()].sort((left, right) =>
      left.owner.localeCompare(right.owner)
    ),
  }
}

function normalizeToolCoverage(
  catalog: Pick<ActionCoverageCatalog, "toolIds" | "toolNames" | "tools">
): Pick<ActionCoverageCatalog, "toolIds" | "toolNames" | "tools"> | object {
  const toolsByReference = new Map<string, ActionToolLink>()
  const toolIds = new Set(catalog.toolIds ?? [])
  const toolNames = new Set(catalog.toolNames ?? [])

  for (const value of catalog.tools ?? []) {
    toolsByReference.set(createToolReference(value), value)
    toolIds.add(value.id)
    toolNames.add(value.toolName)
  }

  return {
    ...(catalog.tools === undefined
      ? {}
      : { tools: [...toolsByReference.values()].sort(compareToolLinks) }),
    ...createOptionalCatalogArray("toolIds", toolIds),
    ...createOptionalCatalogArray("toolNames", toolNames),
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

function createOptionalCatalogArray<TKey extends OptionalStringCatalogKey>(
  key: TKey,
  values: Set<string>
): Pick<ActionCoverageCatalog, TKey> | object {
  if (values.size === 0) {
    return {}
  }

  return {
    [key]: [...values].sort(),
  }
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

function normalizeRequiredCliCommandCoverage(
  values: ActionCoverageCatalog["requiredCliCommandsByOwner"]
): Pick<ActionCoverageCatalog, "requiredCliCommandsByOwner"> | object {
  if (values === undefined) {
    return {}
  }

  const commandsByOwner = new Map<string, Set<string>>()

  for (const value of values) {
    const commands = getOrCreateOperationIds(commandsByOwner, value.owner)

    for (const command of value.commands) {
      commands.add(command)
    }
  }

  return {
    requiredCliCommandsByOwner: [...commandsByOwner.entries()]
      .map(([owner, commands]) => ({
        commands: [...commands].sort(),
        owner,
      }))
      .sort((left, right) => left.owner.localeCompare(right.owner)),
  }
}

function normalizeRequiredJourneyCoverage(
  values: ActionCoverageCatalog["requiredJourneyIdsByOwner"]
): Pick<ActionCoverageCatalog, "requiredJourneyIdsByOwner"> | object {
  if (values === undefined) {
    return {}
  }

  const journeyIdsByOwner = new Map<string, Set<string>>()

  for (const value of values) {
    const journeyIds = getOrCreateOperationIds(journeyIdsByOwner, value.owner)

    for (const journeyId of value.journeyIds) {
      journeyIds.add(journeyId)
    }
  }

  return {
    requiredJourneyIdsByOwner: [...journeyIdsByOwner.entries()]
      .map(([owner, journeyIds]) => ({
        journeyIds: [...journeyIds].sort(),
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
