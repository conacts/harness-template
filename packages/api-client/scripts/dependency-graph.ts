const productionDependencySections = [
  "dependencies",
  "optionalDependencies",
  "unsavedDependencies",
] as const

export function findDependencyPaths(graph: unknown, target: string): string[] {
  const paths: string[] = []
  const roots = Array.isArray(graph) ? graph : [graph]

  for (const root of roots) {
    visitDependencyNode(root, [], target, paths)
  }

  return paths.sort()
}

function visitDependencyNode(
  value: unknown,
  parentPath: readonly string[],
  target: string,
  paths: string[]
): void {
  if (!isUnknownRecord(value)) {
    return
  }

  for (const sectionName of productionDependencySections) {
    const section = value[sectionName]

    if (!isUnknownRecord(section)) {
      continue
    }

    for (const [dependencyName, dependency] of Object.entries(section)) {
      const dependencyPath = [...parentPath, dependencyName]

      if (dependencyName === target) {
        paths.push(dependencyPath.join(" -> "))
      }

      visitDependencyNode(dependency, dependencyPath, target, paths)
    }
  }
}

function isUnknownRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
