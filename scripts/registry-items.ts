export type RegistryItemDefinition = {
  readonly itemName: string
  readonly manifestPath: string
  readonly packageDirectory: string
}

const registryRepository = "conacts/harness-template"

export const registryItems: readonly RegistryItemDefinition[] = [
  {
    itemName: "kernel-logger",
    manifestPath: "packages/logger/registry.json",
    packageDirectory: "packages/logger",
  },
  {
    itemName: "capability-actions",
    manifestPath: "packages/actions/registry.json",
    packageDirectory: "packages/actions",
  },
  {
    itemName: "provider-vercel-queues",
    manifestPath: "packages/queues/registry.json",
    packageDirectory: "packages/queues",
  },
]

export function githubRegistryAddress(itemName: string): string {
  return `${registryRepository}/${itemName}`
}
