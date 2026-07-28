import path from "node:path"

import type { ItemRecord, MutableFinding, WorkspaceRecord } from "./internal.js"
import { isRelativeImportSpecifier } from "./imports.js"
import { atomicEvidence, isConsumerPrerequisite } from "./qualification.js"
import { isForbiddenRegistryImportSpecifier, isSafeRegistryRelativePath } from "./safety.js"
import type { RegistryItemId, RegistryManifestInput, RegistrySourceInputs } from "./schema.js"
import {
  compareCodeUnits,
  finding,
  groupBy,
  itemId,
  npmId,
  stronglyConnectedComponents,
  workspaceId,
} from "./utils.js"

export function validateIncludes(
  manifests: readonly RegistryManifestInput[],
  manifestByPath: ReadonlyMap<string, RegistryManifestInput>,
  findings: MutableFinding[]
): void {
  const adjacency = new Map<string, string[]>()
  for (const manifest of manifests) {
    const includes: string[] = []
    if (manifest.fileKind === "symlink") {
      findings.push(
        finding(
          "SOURCE_PATH_SYMLINK",
          `Registry manifest ${manifest.manifestPath} must not be a symlink.`,
          manifest.manifestPath
        )
      )
    }
    for (const includePath of manifest.includePaths) {
      if (!isSafeRegistryRelativePath(includePath)) {
        findings.push(
          finding(
            "INCLUDE_PATH_INVALID",
            "Registry manifest contains an unsafe include path.",
            manifest.manifestPath
          )
        )
      } else if (manifestByPath.has(includePath)) {
        includes.push(includePath)
      }
    }
    adjacency.set(manifest.manifestPath, includes.sort(compareCodeUnits))
  }

  for (const component of stronglyConnectedComponents(
    manifests.map((manifest) => manifest.manifestPath),
    adjacency
  )) {
    if (
      component.length > 1 ||
      adjacency.get(component[0] ?? "")?.includes(component[0] ?? "") === true
    ) {
      findings.push(
        finding(
          "INCLUDE_CYCLE",
          `Registry includes contain a cycle: ${component.join(" -> ")}.`,
          component[0] ?? null
        )
      )
    }
  }
}

export function validateCandidateDispositions(
  inputs: RegistrySourceInputs,
  workspaceByPath: ReadonlyMap<string, WorkspaceRecord>,
  findings: MutableFinding[]
): void {
  const seen = new Set<string>()
  for (const candidate of inputs.candidates.candidates) {
    const classified = inputs.classifications.filter(
      (entry) => entry.registryItemName === candidate.itemName
    )
    if (
      seen.has(candidate.itemName) ||
      classified.length !== 1 ||
      classified[0]?.registryEligible !== true ||
      !workspaceByPath.has(classified[0].workspacePath)
    ) {
      findings.push(
        finding(
          "CANDIDATE_DISPOSITION_INVALID",
          `Candidate disposition ${candidate.itemName} must uniquely name an eligible workspace.`,
          "registry/candidates.json",
          itemId(candidate.itemName)
        )
      )
    }
    seen.add(candidate.itemName)
  }
}

export function validateWorkspaceDependencies(
  workspace: WorkspaceRecord,
  workspaceByName: ReadonlyMap<string, WorkspaceRecord>,
  findings: MutableFinding[]
): void {
  const byName = groupBy(workspace.input.dependencies, (dependency) => dependency.name)
  for (const [name, dependencies] of byName) {
    const reportedName = registryDependencyNameForReport(name)
    if (reportedName === "[REDACTED]") {
      continue
    }
    const nonDevelopment = dependencies.filter(
      (dependency) => dependency.scope !== "development-prerequisite"
    )
    if (nonDevelopment.length > 1) {
      findings.push(
        finding(
          "WORKSPACE_DEPENDENCY_DUPLICATE",
          `${workspace.input.packageName} declares ${reportedName} in multiple runtime dependency sections.`,
          workspace.input.manifestPath,
          null,
          reportedName.startsWith("@repo/") ? workspaceId(reportedName) : npmId(reportedName)
        )
      )
    }
    for (const dependency of dependencies) {
      const safe = isSafeRegistryDependencySpecifier(dependency.name, dependency.specifier)
      if (!safe) {
        findings.push(
          finding(
            "WORKSPACE_DEPENDENCY_PROTOCOL_UNSAFE",
            `${workspace.input.packageName} uses an unsafe dependency specifier for ${reportedName}.`,
            workspace.input.manifestPath,
            null,
            reportedName.startsWith("@repo/")
              ? (workspaceByName.get(reportedName)?.id ?? workspaceId(reportedName))
              : npmId(reportedName)
          )
        )
      }
    }
  }
}

export function validateWorkspaceLifecycleScripts(
  workspace: WorkspaceRecord,
  findings: MutableFinding[]
): void {
  for (const scriptName of workspace.input.lifecycleScripts) {
    findings.push(
      finding(
        "WORKSPACE_LIFECYCLE_SCRIPT_UNTESTED",
        `${workspace.input.packageName} declares unsupported dependency lifecycle script ${scriptName}.`,
        workspace.input.manifestPath,
        null,
        workspace.id
      )
    )
  }
}

export function registryDependencySpecifierForReport(
  dependencyName: string,
  specifier: string
): string {
  return isSafeRegistryDependencySpecifier(dependencyName, specifier) ? specifier : "[REDACTED]"
}

export function registryItemDependencyForReport(dependency: string): string {
  return registryDependencyNameForReport(dependency)
}

export function registryDependencyNameForReport(dependency: string): string {
  return /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(dependency)
    ? dependency
    : "[REDACTED]"
}

function isSafeRegistryDependencySpecifier(dependencyName: string, specifier: string): boolean {
  return dependencyName.startsWith("@repo/")
    ? specifier === "workspace:*"
    : isSafeExternalDependencySpecifier(specifier)
}

export function validateSourceImports(
  workspace: WorkspaceRecord,
  findings: MutableFinding[]
): void {
  const declarations = groupBy(workspace.input.dependencies, (dependency) => dependency.name)
  for (const sourceImport of workspace.input.sourceImports) {
    if (isRelativeImportSpecifier(sourceImport.specifier)) {
      const resolvedPath = path.posix.normalize(
        path.posix.join(path.posix.dirname(sourceImport.path), sourceImport.specifier)
      )
      const staysWithinWorkspace =
        resolvedPath === workspace.input.workspacePath ||
        resolvedPath.startsWith(`${workspace.input.workspacePath}/`)

      if (!staysWithinWorkspace) {
        findings.push(
          finding(
            "SOURCE_IMPORT_UNDECLARED",
            `${sourceImport.path} imports a relative path outside its owning workspace.`,
            sourceImport.path,
            null,
            workspace.id
          )
        )
      }
      continue
    }

    if (isForbiddenRegistryImportSpecifier(sourceImport.specifier)) {
      findings.push(
        finding(
          "SOURCE_IMPORT_UNDECLARED",
          `${sourceImport.path} imports a forbidden absolute or local-file specifier.`,
          sourceImport.path
        )
      )
      continue
    }

    if (sourceImport.specifier === workspace.input.packageName) {
      continue
    }
    const declared = declarations.get(sourceImport.specifier) ?? []
    const valid =
      sourceImport.sourceKind === "test" || isConsumerPrerequisite(workspace)
        ? declared.length > 0
        : declared.some((dependency) => dependency.scope !== "development-prerequisite")

    if (!valid) {
      findings.push(
        finding(
          "SOURCE_IMPORT_UNDECLARED",
          `${sourceImport.path} imports ${sourceImport.specifier} without an appropriate package manifest dependency.`,
          sourceImport.path,
          null,
          sourceImport.specifier.startsWith("@repo/")
            ? workspaceId(sourceImport.specifier)
            : npmId(sourceImport.specifier)
        )
      )
    }
  }
}

export function validateAtomicRegistryClosure(
  items: readonly ItemRecord[],
  itemByName: ReadonlyMap<string, ItemRecord>,
  workspaceByName: ReadonlyMap<string, WorkspaceRecord>,
  actualTargets: ReadonlyMap<RegistryItemId, ReadonlySet<RegistryItemId>>,
  findings: MutableFinding[]
): void {
  for (const item of items) {
    if (item.itemKind !== "atomic" || item.owner === null) {
      continue
    }

    const expectedTargets = new Set<RegistryItemId>()
    for (const dependency of item.owner.input.dependencies) {
      if (!dependency.name.startsWith("@repo/")) {
        continue
      }
      const targetWorkspace = workspaceByName.get(dependency.name)
      if (targetWorkspace === undefined) {
        continue
      }
      if (
        dependency.scope === "development-prerequisite" &&
        isConsumerPrerequisite(targetWorkspace)
      ) {
        continue
      }
      const targetItemName = targetWorkspace.classification?.registryItemName
      const targetItem = targetItemName === undefined ? undefined : itemByName.get(targetItemName)
      if (targetItem === undefined) {
        findings.push(
          finding(
            "REGISTRY_DEPENDENCY_MISSING",
            `${item.name} cannot close workspace dependency ${dependency.name} through a root registry item.`,
            item.manifestPath,
            item.id,
            targetWorkspace.id
          )
        )
        continue
      }
      expectedTargets.add(targetItem.id)
    }

    const actual = actualTargets.get(item.id) ?? new Set<RegistryItemId>()
    for (const expected of expectedTargets) {
      if (!actual.has(expected)) {
        findings.push(
          finding(
            "REGISTRY_DEPENDENCY_MISSING",
            `${item.name} is missing internal registry edge to ${expected}.`,
            item.manifestPath,
            item.id,
            expected
          )
        )
      }
    }
    for (const target of actual) {
      if (!expectedTargets.has(target)) {
        findings.push(
          finding(
            "REGISTRY_DEPENDENCY_UNEXPECTED",
            `${item.name} declares registry edge ${target} without a matching workspace dependency.`,
            item.manifestPath,
            item.id,
            target
          )
        )
      }
    }
  }
}

export function validateRegistryCycles(
  items: readonly ItemRecord[],
  adjacency: ReadonlyMap<RegistryItemId, readonly RegistryItemId[]>,
  findings: MutableFinding[]
): void {
  for (const component of stronglyConnectedComponents(
    items.map((item) => item.id),
    adjacency
  )) {
    const first = component[0]
    if (
      first !== undefined &&
      (component.length > 1 || adjacency.get(first)?.includes(first) === true)
    ) {
      const containsPack = component.some(
        (id) => items.find((item) => item.id === id)?.itemKind === "pack"
      )
      findings.push(
        finding(
          containsPack ? "PACK_DEPENDENCY_CYCLE" : "REGISTRY_DEPENDENCY_CYCLE",
          `Registry dependencies contain a cycle: ${component.join(" -> ")}.`,
          null,
          first
        )
      )
    }
  }
}

export function validateAtomicInventory(
  item: ItemRecord,
  claims: readonly { readonly itemId: RegistryItemId; readonly sourcePath: string }[],
  findings: MutableFinding[]
): void {
  if (item.owner === null) {
    return
  }
  const expected = new Set(item.owner.input.sourceEntries.map((entry) => entry.path))
  const actual = new Set(
    claims.filter((claim) => claim.itemId === item.id).map((claim) => claim.sourcePath)
  )
  const missing = [...expected]
    .filter((sourcePath) => !actual.has(sourcePath))
    .sort(compareCodeUnits)
  const unexpected = [...actual]
    .filter((sourcePath) => !expected.has(sourcePath))
    .sort(compareCodeUnits)

  if (missing.length > 0 || unexpected.length > 0) {
    findings.push(
      finding(
        "REGISTRY_FILE_INVENTORY_DRIFT",
        `${item.name} file inventory drifted (missing: ${missing.join(", ") || "<none>"}; unexpected: ${unexpected.join(", ") || "<none>"}).`,
        item.manifestPath,
        item.id,
        item.owner.id
      )
    )
  }
}

export function validateInstallMetadata(item: ItemRecord, findings: MutableFinding[]): void {
  if (
    item.definition.css !== undefined ||
    item.definition.cssVars !== undefined ||
    item.definition.envVars !== undefined ||
    item.definition.extends !== undefined ||
    item.definition.tailwind !== undefined ||
    (item.definition.dependencies?.length ?? 0) > 0 ||
    (item.definition.devDependencies?.length ?? 0) > 0
  ) {
    findings.push(
      finding(
        "REGISTRY_INSTALL_METADATA_FORBIDDEN",
        `${item.name} must use explicit source file claims only; package dependencies, environment values, CSS mutations, and registry inheritance are forbidden.`,
        item.manifestPath,
        item.id
      )
    )
  }

  if (item.definition.files.some((file) => file.content !== undefined)) {
    findings.push(
      finding(
        "REGISTRY_FILE_CONTENT_FORBIDDEN",
        `${item.name} must reference repository-owned source files; inline registry file content is forbidden.`,
        item.manifestPath,
        item.id
      )
    )
  }

  if (item.owner === null) {
    return
  }
  const declaredNpm = new Set(
    item.owner.input.dependencies
      .filter((dependency) => !dependency.name.startsWith("@repo/"))
      .map((dependency) => dependency.name)
  )
  for (const dependency of [
    ...(item.definition.dependencies ?? []),
    ...(item.definition.devDependencies ?? []),
  ]) {
    if (!declaredNpm.has(dependency)) {
      const reportedDependency = registryItemDependencyForReport(dependency)
      findings.push(
        finding(
          "ITEM_NPM_DEPENDENCY_UNDECLARED",
          `${item.name} declares item-level npm dependency ${reportedDependency} absent from package.json.`,
          item.manifestPath,
          item.id,
          reportedDependency === "[REDACTED]" ? null : npmId(reportedDependency)
        )
      )
    }
  }
}

export function validateRequiredSurfaces(item: ItemRecord, findings: MutableFinding[]): void {
  for (const evidence of atomicEvidence(item)) {
    if (evidence.status === "missing") {
      findings.push(
        finding(
          "WORKSPACE_REQUIRED_SURFACE_MISSING",
          `${item.name} is missing source-derived required surface ${evidence.name}.`,
          item.owner?.input.workspacePath ?? item.manifestPath,
          item.id,
          item.owner?.id ?? null
        )
      )
    }
  }
}

function isSafeExternalDependencySpecifier(specifier: string): boolean {
  const normalizedSpecifier = specifier.toLowerCase()
  const isRegistryAlias = /^npm:(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*@[^/\\:]+$/i.test(
    specifier
  )
  const hasNonRegistryAddressSyntax = specifier.includes("/") || specifier.includes(":")
  const isTarball = /\.(?:tar|tar\.gz|tgz)$/i.test(specifier)
  const unsafePrefixes = [
    "file:",
    "git:",
    "git+",
    "github:",
    "http:",
    "https:",
    "link:",
    "patch:",
    "portal:",
    "workspace:",
  ]

  return (
    specifier.length > 0 &&
    !isTarball &&
    (!hasNonRegistryAddressSyntax || isRegistryAlias) &&
    !unsafePrefixes.some((prefix) => normalizedSpecifier.startsWith(prefix)) &&
    !specifier.includes("\\") &&
    !specifier.includes("\0") &&
    !specifier.startsWith("/") &&
    !specifier.startsWith("./") &&
    !specifier.startsWith("../") &&
    !specifier.includes("/../")
  )
}
