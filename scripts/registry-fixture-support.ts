import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import {
  isForbiddenRegistrySourcePath,
  isGeneratedRegistrySourcePath,
  isSafeRegistryRelativePath,
  type RegistryWorkspaceManifestInput,
} from "../packages/harness/src/registry-source-graph/index.js"

type DependencyMap = Readonly<Record<string, string>>

type FixturePackageExpectation = {
  readonly dependencies: DependencyMap
  readonly devDependencies: DependencyMap
  readonly name: string
  readonly optionalDependencies: DependencyMap
  readonly peerDependencies: DependencyMap
  readonly workspace: string
}

export type FixtureExpectations = {
  readonly forbiddenContentMarkers: readonly string[]
  readonly installedTargets: readonly string[]
  readonly packages: readonly FixturePackageExpectation[]
  readonly schemaVersion: 1
}

export type SnapshotEntry = {
  readonly digest: string | null
  readonly kind: "directory" | "file" | "symbolic-link"
}

export type RegistryInstallClaim = {
  readonly itemName: string
  readonly sourcePath: string
  readonly targetPath: string
}

export function createFixtureExpectations(options: {
  readonly installedTargets: readonly string[]
  readonly packages: readonly RegistryWorkspaceManifestInput[]
  readonly repoRoot: string
}): FixtureExpectations {
  const forbiddenContentMarkers = [options.repoRoot, pathToFileURL(options.repoRoot).href]
  const codexWorktreesRoot = findCodexWorktreesRoot(options.repoRoot)

  if (codexWorktreesRoot !== null) {
    forbiddenContentMarkers.push(codexWorktreesRoot, pathToFileURL(codexWorktreesRoot).href)
  }

  return {
    forbiddenContentMarkers: uniqueSorted(forbiddenContentMarkers),
    installedTargets: uniqueSorted(options.installedTargets.map(normalizeInstallTarget)),
    packages: options.packages.map(createPackageExpectation),
    schemaVersion: 1,
  }
}

export function copyWorkspaceSource(options: {
  readonly fixtureRoot: string
  readonly repoRoot: string
  readonly workspace: RegistryWorkspaceManifestInput
}): void {
  const prefix = `${options.workspace.workspacePath}/`

  assertWorkspaceTreeSafe(options.repoRoot, options.workspace.workspacePath)

  for (const entry of options.workspace.sourceEntries) {
    const sourcePath = normalizeRepositoryPath(entry.path)

    if (
      entry.kind !== "file" ||
      !sourcePath.startsWith(prefix) ||
      isForbiddenRegistrySourcePath(sourcePath.slice(prefix.length))
    ) {
      throw new Error(
        `${options.workspace.packageName} prerequisite contains an unsafe source entry: ${sourcePath}.`
      )
    }

    assertSourceFileHasNoSymlink(options.repoRoot, sourcePath)
    const targetPath = path.join(options.fixtureRoot, sourcePath)
    fs.mkdirSync(path.dirname(targetPath), { recursive: true })
    fs.copyFileSync(path.join(options.repoRoot, sourcePath), targetPath, fs.constants.COPYFILE_EXCL)
  }
}

export function assertCleanInstallTargets(
  snapshot: ReadonlyMap<string, SnapshotEntry>,
  targets: readonly string[]
): void {
  for (const existingPath of snapshot.keys()) {
    normalizeRepositoryPath(existingPath)
  }

  const targetSet = new Set(targets)

  if (targetSet.size !== targets.length) {
    throw new Error("Registry graph contains duplicate install targets.")
  }

  for (let index = 0; index < targets.length; index += 1) {
    const targetInput = targets[index]

    if (targetInput === undefined) {
      throw new Error("Registry target index is missing.")
    }
    const target = normalizeInstallTarget(targetInput)

    for (let otherIndex = index + 1; otherIndex < targets.length; otherIndex += 1) {
      const otherInput = targets[otherIndex]

      if (otherInput === undefined) {
        throw new Error("Registry comparison target index is missing.")
      }
      const other = normalizeInstallTarget(otherInput)

      if (portablePathKey(target) === portablePathKey(other)) {
        throw new Error(`Registry targets collide portably: ${target}, ${other}.`)
      }
      if (isPortableAncestor(target, other) || isPortableAncestor(other, target)) {
        throw new Error(`Registry targets have an ancestor collision: ${target}, ${other}.`)
      }
    }

    for (const [existingPath, entry] of snapshot) {
      if (portablePathKey(existingPath) === portablePathKey(target)) {
        throw new Error(`Registry target already exists: ${target}.`)
      }
      if (isPortableAncestor(target, existingPath)) {
        throw new Error(`Registry target owns an existing ancestor path: ${target}.`)
      }
      if (
        isPortableAncestor(existingPath, target) &&
        (!isExactAncestor(existingPath, target) || entry.kind !== "directory")
      ) {
        throw new Error(`Registry target has an unsafe existing ancestor: ${target}.`)
      }
    }
  }
}

export function assertExactInstallDiff(
  before: ReadonlyMap<string, SnapshotEntry>,
  after: ReadonlyMap<string, SnapshotEntry>,
  targets: readonly string[]
): void {
  for (const [entryPath, beforeEntry] of before) {
    const afterEntry = after.get(entryPath)

    if (
      afterEntry === undefined ||
      beforeEntry.kind !== afterEntry.kind ||
      beforeEntry.digest !== afterEntry.digest
    ) {
      throw new Error(`Registry installation changed consumer-owned path: ${entryPath}.`)
    }
  }

  const addedEntries = [...after.entries()].filter(([entryPath]) => !before.has(entryPath))
  const addedFiles = addedEntries
    .filter(([, entry]) => entry.kind === "file")
    .map(([entryPath]) => entryPath)
    .sort(compareText)
  const addedDirectories = addedEntries
    .filter(([, entry]) => entry.kind === "directory")
    .map(([entryPath]) => entryPath)
    .sort(compareText)
  const expectedFiles = uniqueSorted(targets.map(normalizeInstallTarget))
  const expectedDirectories = uniqueSorted(
    expectedFiles.flatMap(parentPaths).filter((directory) => !before.has(directory))
  )

  if (JSON.stringify(addedFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error(
      `Registry installation added unexpected files: ${JSON.stringify({
        actual: addedFiles,
        expected: expectedFiles,
      })}.`
    )
  }
  if (JSON.stringify(addedDirectories) !== JSON.stringify(expectedDirectories)) {
    throw new Error(
      `Registry installation added unexpected directories: ${JSON.stringify({
        actual: addedDirectories,
        expected: expectedDirectories,
      })}.`
    )
  }
}

export function assertFixtureSnapshotUnchanged(
  before: ReadonlyMap<string, SnapshotEntry>,
  after: ReadonlyMap<string, SnapshotEntry>
): void {
  const entryPaths = uniqueSorted([...before.keys(), ...after.keys()])

  for (const entryPath of entryPaths) {
    const beforeEntry = before.get(entryPath)
    const afterEntry = after.get(entryPath)

    if (beforeEntry === undefined) {
      throw new Error(`Registry package tasks added an undeclared output: ${entryPath}.`)
    }
    if (afterEntry === undefined) {
      throw new Error(`Registry package tasks removed fixture path: ${entryPath}.`)
    }
    if (beforeEntry.kind !== afterEntry.kind || beforeEntry.digest !== afterEntry.digest) {
      throw new Error(`Registry package tasks changed fixture path: ${entryPath}.`)
    }
  }
}

export function assertInstalledSourcesMatchClaims(options: {
  readonly claims: readonly RegistryInstallClaim[]
  readonly fixtureRoot: string
  readonly repoRoot: string
}): void {
  for (const claim of options.claims) {
    const sourcePath = normalizeRepositoryPath(claim.sourcePath)
    const targetPath = normalizeInstallTarget(claim.targetPath)

    assertSourceFileHasNoSymlink(options.repoRoot, sourcePath)
    const source = fs.readFileSync(path.join(options.repoRoot, sourcePath))
    const installed = fs.readFileSync(path.join(options.fixtureRoot, targetPath))

    if (!source.equals(installed)) {
      throw new Error(
        `${claim.itemName} installed target ${targetPath} does not match canonical source ${sourcePath}.`
      )
    }
  }
}

export function readFixtureSnapshot(root: string): Map<string, SnapshotEntry> {
  return readSnapshot(root, { allowSymbolicLinks: false, ignoredPaths: [] })
}

export function readTaskFixtureSnapshot(
  root: string,
  ignoredPaths: readonly string[]
): Map<string, SnapshotEntry> {
  return readSnapshot(root, {
    allowSymbolicLinks: true,
    ignoredPaths: uniqueSorted(ignoredPaths.map(normalizeRepositoryPath)),
  })
}

function readSnapshot(
  root: string,
  options: {
    readonly allowSymbolicLinks: boolean
    readonly ignoredPaths: readonly string[]
  }
): Map<string, SnapshotEntry> {
  const snapshot = new Map<string, SnapshotEntry>()

  const visit = (current: string): void => {
    const entries = fs
      .readdirSync(current, { withFileTypes: true })
      .sort((left, right) => compareText(left.name, right.name))

    for (const entry of entries) {
      const absolutePath = path.join(current, entry.name)
      const relativePath = path.relative(root, absolutePath).split(path.sep).join("/")

      if (
        options.ignoredPaths.some(
          (ignoredPath) =>
            relativePath === ignoredPath || relativePath.startsWith(`${ignoredPath}/`)
        )
      ) {
        continue
      }

      const stat = fs.lstatSync(absolutePath)

      if (stat.isSymbolicLink()) {
        if (!options.allowSymbolicLinks) {
          throw new Error(`Registry fixture contains a symbolic link: ${relativePath}.`)
        }

        snapshot.set(relativePath, {
          digest: createHash("sha256").update(fs.readlinkSync(absolutePath)).digest("hex"),
          kind: "symbolic-link",
        })
        continue
      }
      if (stat.isDirectory()) {
        snapshot.set(relativePath, { digest: null, kind: "directory" })
        visit(absolutePath)
        continue
      }
      if (!stat.isFile()) {
        throw new Error(`Registry fixture contains a non-regular entry: ${relativePath}.`)
      }

      snapshot.set(relativePath, {
        digest: createHash("sha256").update(fs.readFileSync(absolutePath)).digest("hex"),
        kind: "file",
      })
    }
  }

  visit(root)
  return snapshot
}

export function normalizeInstallTarget(input: string): string {
  const withoutRootAlias = input.startsWith("~/") ? input.slice(2) : input
  return normalizeRepositoryPath(withoutRootAlias)
}

function normalizeRepositoryPath(input: string): string {
  if (!isSafeRegistryRelativePath(input)) {
    throw new Error(`Registry path is not a normalized relative path: ${input}.`)
  }
  return input
}

function findCodexWorktreesRoot(repoRoot: string): string | null {
  const resolved = path.resolve(repoRoot)
  const marker = `${path.sep}.codex${path.sep}worktrees`
  const markerIndex = resolved.indexOf(marker)

  if (markerIndex < 0) {
    return null
  }

  const root = resolved.slice(0, markerIndex + marker.length)
  return resolved.startsWith(`${root}${path.sep}`) ? root : null
}

function createPackageExpectation(
  workspace: RegistryWorkspaceManifestInput
): FixturePackageExpectation {
  const dependencies: Record<string, string> = {}
  const devDependencies: Record<string, string> = {}
  const optionalDependencies: Record<string, string> = {}
  const peerDependencies: Record<string, string> = {}

  for (const dependency of workspace.dependencies) {
    const target =
      dependency.scope === "runtime"
        ? dependencies
        : dependency.scope === "development-prerequisite"
          ? devDependencies
          : dependency.scope === "optional"
            ? optionalDependencies
            : peerDependencies

    if (dependency.name in target) {
      throw new Error(
        `${workspace.packageName} repeats ${dependency.name} in one dependency group.`
      )
    }
    target[dependency.name] = dependency.specifier
  }

  return {
    dependencies: sortRecord(dependencies),
    devDependencies: sortRecord(devDependencies),
    name: workspace.packageName,
    optionalDependencies: sortRecord(optionalDependencies),
    peerDependencies: sortRecord(peerDependencies),
    workspace: workspace.workspacePath,
  }
}

function assertSourceFileHasNoSymlink(repoRoot: string, sourcePath: string): void {
  let currentPath = repoRoot

  for (const segment of sourcePath.split("/")) {
    currentPath = path.join(currentPath, segment)
    const stat = fs.lstatSync(currentPath)

    if (stat.isSymbolicLink()) {
      throw new Error(`Registry prerequisite source contains a symlink: ${sourcePath}.`)
    }
  }

  if (!fs.lstatSync(path.join(repoRoot, sourcePath)).isFile()) {
    throw new Error(`Registry prerequisite source is not a regular file: ${sourcePath}.`)
  }
}

function assertWorkspaceTreeSafe(repoRoot: string, workspacePath: string): void {
  const normalizedWorkspacePath = normalizeRepositoryPath(workspacePath)

  const visit = (relativeDirectory: string): void => {
    const entries = fs.readdirSync(path.join(repoRoot, relativeDirectory), {
      withFileTypes: true,
    })

    for (const entry of entries) {
      const relativePath = `${relativeDirectory}/${entry.name}`
      const workspaceRelativePath = relativePath.slice(normalizedWorkspacePath.length + 1)

      if (
        isGeneratedRegistrySourcePath(workspaceRelativePath) ||
        relativePath === `${normalizedWorkspacePath}/registry.json`
      ) {
        continue
      }
      if (entry.isSymbolicLink() || isForbiddenRegistrySourcePath(workspaceRelativePath)) {
        throw new Error(`Registry prerequisite contains a forbidden path: ${relativePath}.`)
      }
      if (entry.isDirectory()) {
        visit(relativePath)
      } else if (!entry.isFile()) {
        throw new Error(`Registry prerequisite contains a non-regular path: ${relativePath}.`)
      }
    }
  }

  visit(normalizedWorkspacePath)
}

function parentPaths(target: string): string[] {
  const segments = target.split("/")
  const parents: string[] = []

  for (let index = 1; index < segments.length; index += 1) {
    parents.push(segments.slice(0, index).join("/"))
  }
  return parents
}

function portablePathKey(input: string): string {
  return input.normalize("NFC").toLowerCase()
}

function isExactAncestor(parent: string, child: string): boolean {
  return child.startsWith(`${parent}/`)
}

function isPortableAncestor(parent: string, child: string): boolean {
  return portablePathKey(child).startsWith(`${portablePathKey(parent)}/`)
}

function sortRecord(input: Record<string, string>): DependencyMap {
  return Object.fromEntries(
    Object.entries(input).sort(([left], [right]) => compareText(left, right))
  )
}

function uniqueSorted<A extends string>(values: readonly A[]): A[] {
  return [...new Set(values)].sort(compareText)
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}
