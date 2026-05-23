import type { ActionCoverageCatalog } from "./coverage.js"

export function normalizeActionCoverageCatalog(
  catalog: ActionCoverageCatalog
): ActionCoverageCatalog {
  return {
    ...normalizeOptionalCatalogValues("apiOperationIds", catalog.apiOperationIds),
    ...normalizeOptionalCatalogValues("cliCommands", catalog.cliCommands),
    ...normalizeOptionalCatalogValues("cronJobIds", catalog.cronJobIds),
    ...normalizeOptionalCatalogValues("harnessCommands", catalog.harnessCommands),
    ...normalizeOptionalCatalogValues("journeyIds", catalog.journeyIds),
    ...normalizeOptionalCatalogValues("sdkMethods", catalog.sdkMethods),
    ...normalizeOptionalCatalogValues("toolIds", catalog.toolIds),
    ...normalizeOptionalCatalogValues("toolNames", catalog.toolNames),
    ...normalizeOptionalCatalogValues("workflowIds", catalog.workflowIds),
  }
}

function normalizeOptionalCatalogValues<TKey extends keyof ActionCoverageCatalog>(
  key: TKey,
  values: ActionCoverageCatalog[TKey]
): Pick<ActionCoverageCatalog, TKey> | object {
  if (values === undefined) {
    return {}
  }

  return {
    [key]: [...new Set(values)].sort(),
  }
}
