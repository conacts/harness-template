import type {
  JsonValue,
  RegistryFileClaim,
  RegistryGraphNodeId,
  RegistryItemDefinition,
  RegistryItemId,
  RegistryNpmId,
  RegistrySourceGraphEdge,
  RegistrySourceGraphFinding,
  RegistrySourceGraphFindingCode,
  RegistryWorkspaceId,
} from "./schema.js"

export const REGISTRY_ITEM_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const WORKSPACE_PACKAGE_NAME_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/

export function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

export function registryRepositoryAddress(repository: string): string {
  const prefix = "https://github.com/"

  return repository.startsWith(prefix)
    ? repository.slice(prefix.length).replace(/\/+$/, "")
    : repository.replace(/^\/+|\/+$/g, "")
}

export function parseRegistryDependencyAddress(
  address: string,
  repositoryAddress: string
): string | null {
  const prefix = `${repositoryAddress}/`
  if (!address.startsWith(prefix)) {
    return null
  }
  const itemName = address.slice(prefix.length)

  return REGISTRY_ITEM_NAME_PATTERN.test(itemName) ? itemName : null
}

export function canonicalizeDefinition(definition: RegistryItemDefinition): RegistryItemDefinition {
  return {
    ...(definition.author === undefined ? {} : { author: definition.author }),
    ...(definition.categories === undefined
      ? {}
      : { categories: [...definition.categories].sort(compareCodeUnits) }),
    ...(definition.css === undefined ? {} : { css: canonicalizeJson(definition.css) }),
    ...(definition.cssVars === undefined ? {} : { cssVars: canonicalizeJson(definition.cssVars) }),
    ...(definition.dependencies === undefined
      ? {}
      : { dependencies: [...definition.dependencies].sort(compareCodeUnits) }),
    ...(definition.description === undefined ? {} : { description: definition.description }),
    ...(definition.devDependencies === undefined
      ? {}
      : { devDependencies: [...definition.devDependencies].sort(compareCodeUnits) }),
    ...(definition.docs === undefined ? {} : { docs: definition.docs }),
    ...(definition.envVars === undefined
      ? {}
      : {
          envVars: Object.fromEntries(
            Object.keys(definition.envVars)
              .sort(compareCodeUnits)
              .map((key) => [key, "[REDACTED]"])
          ),
        }),
    ...(definition.extends === undefined ? {} : { extends: definition.extends }),
    files: [...definition.files]
      .map((file) => ({
        ...(file.content === undefined ? {} : { content: "[REDACTED]" }),
        path: file.path,
        ...(file.target === undefined ? {} : { target: file.target }),
        type: file.type,
      }))
      .sort(
        (left, right) =>
          compareCodeUnits(left.target ?? "", right.target ?? "") ||
          compareCodeUnits(left.path, right.path) ||
          compareCodeUnits(left.type, right.type)
      ),
    ...(definition.meta === undefined ? {} : { meta: canonicalizeJson(definition.meta) }),
    name: definition.name,
    registryDependencies: [...definition.registryDependencies].sort(compareCodeUnits),
    ...(definition.tailwind === undefined ? {} : { tailwind: "[REDACTED]" }),
    ...(definition.title === undefined ? {} : { title: definition.title }),
    type: definition.type,
  }
}

function canonicalizeJson(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson)
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => compareCodeUnits(left, right))
        .map(([key, child]) => [key, canonicalizeJson(child)])
    )
  }
  return value
}

export function stronglyConnectedComponents<Node extends string>(
  nodes: readonly Node[],
  adjacency: ReadonlyMap<Node, readonly Node[]>
): readonly Node[][] {
  let nextIndex = 0
  const indexes = new Map<Node, number>()
  const lowLinks = new Map<Node, number>()
  const stack: Node[] = []
  const onStack = new Set<Node>()
  const components: Node[][] = []

  const visit = (node: Node): void => {
    indexes.set(node, nextIndex)
    lowLinks.set(node, nextIndex)
    nextIndex += 1
    stack.push(node)
    onStack.add(node)

    for (const target of adjacency.get(node) ?? []) {
      if (!indexes.has(target)) {
        visit(target)
        lowLinks.set(node, Math.min(lowLinks.get(node) ?? 0, lowLinks.get(target) ?? 0))
      } else if (onStack.has(target)) {
        lowLinks.set(node, Math.min(lowLinks.get(node) ?? 0, indexes.get(target) ?? 0))
      }
    }

    if (lowLinks.get(node) !== indexes.get(node)) {
      return
    }

    const component: Node[] = []
    while (stack.length > 0) {
      const member = stack.pop()
      if (member === undefined) {
        break
      }
      onStack.delete(member)
      component.push(member)
      if (member === node) {
        break
      }
    }
    components.push(component.sort(compareCodeUnits))
  }

  for (const node of [...nodes].sort(compareCodeUnits)) {
    if (!indexes.has(node)) {
      visit(node)
    }
  }

  return components.sort((left, right) => compareCodeUnits(left[0] ?? "", right[0] ?? ""))
}

export function groupBy<Value, Key extends string>(
  values: readonly Value[],
  keyOf: (value: Value) => Key
): Map<Key, Value[]> {
  const groups = new Map<Key, Value[]>()
  for (const value of values) {
    const key = keyOf(value)
    const group = groups.get(key) ?? []
    group.push(value)
    groups.set(key, group)
  }
  return groups
}

export function itemId(name: string): RegistryItemId {
  return `item:${name}`
}

export function workspaceId(packageName: string): RegistryWorkspaceId {
  return `workspace:${packageName}`
}

export function npmId(packageName: string): RegistryNpmId {
  return `npm:${packageName}`
}

export function finding(
  code: RegistrySourceGraphFindingCode,
  message: string,
  pathValue: string | null = null,
  itemIdValue: RegistryItemId | null = null,
  relatedId: RegistryGraphNodeId | null = null
): RegistrySourceGraphFinding {
  return { code, itemId: itemIdValue, message, path: pathValue, relatedId }
}

export function compareFindings(
  left: RegistrySourceGraphFinding,
  right: RegistrySourceGraphFinding
): number {
  return (
    compareCodeUnits(left.code, right.code) ||
    compareCodeUnits(left.path ?? "", right.path ?? "") ||
    compareCodeUnits(left.itemId ?? "", right.itemId ?? "") ||
    compareCodeUnits(left.relatedId ?? "", right.relatedId ?? "") ||
    compareCodeUnits(left.message, right.message)
  )
}

export function compareEdges(
  left: RegistrySourceGraphEdge,
  right: RegistrySourceGraphEdge
): number {
  return compareCodeUnits(left.id, right.id)
}

export function compareFileClaims(left: RegistryFileClaim, right: RegistryFileClaim): number {
  return (
    compareCodeUnits(left.targetPath, right.targetPath) ||
    compareCodeUnits(left.itemId, right.itemId) ||
    compareCodeUnits(left.sourcePath, right.sourcePath)
  )
}

export function unique<Value>(value: Value, index: number, values: readonly Value[]): boolean {
  return values.indexOf(value) === index
}
