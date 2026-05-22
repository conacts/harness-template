import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const readmePath = path.join(root, "README.md")
const workspaceRoots = ["apps", "packages"]
const allowedDocOnlyShapeEntries = new Set(["packages/observability"])

function listWorkspaceDirectories(workspaceRoot) {
  const absoluteRoot = path.join(root, workspaceRoot)

  return readdirSync(absoluteRoot)
    .map((name) => `${workspaceRoot}/${name}`)
    .filter((relativeDirectory) => existsSync(path.join(root, relativeDirectory, "package.json")))
    .sort()
}

function readCurrentShapeSection() {
  const readme = readFileSync(readmePath, "utf8")
  const match = /^## Current Shape\n(?<section>[\s\S]*?)^## Commands$/m.exec(readme)

  if (!match?.groups?.section) {
    throw new Error("README.md is missing a `## Current Shape` section before `## Commands`.")
  }

  return match.groups.section
}

function collectDocumentedShapeEntries(section) {
  return [...section.matchAll(/^- `((?:apps|packages)\/[^`]+)`:/gm)].map((match) => match[1])
}

function findDuplicates(values) {
  const seen = new Set()
  const duplicates = new Set()

  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value)
      continue
    }

    seen.add(value)
  }

  return [...duplicates].sort()
}

const workspaceShapeEntries = workspaceRoots.flatMap(listWorkspaceDirectories)
const expectedShapeEntries = new Set([...workspaceShapeEntries, ...allowedDocOnlyShapeEntries])
const documentedShapeEntries = collectDocumentedShapeEntries(readCurrentShapeSection())
const documentedShapeEntrySet = new Set(documentedShapeEntries)
const failures = []

for (const entry of allowedDocOnlyShapeEntries) {
  if (!existsSync(path.join(root, entry))) {
    failures.push(`README shape allowlist entry ${entry} does not exist.`)
  }
}

const missingEntries = [...expectedShapeEntries]
  .filter((entry) => !documentedShapeEntrySet.has(entry))
  .sort()

if (missingEntries.length > 0) {
  failures.push(`README Current Shape is missing: ${missingEntries.join(", ")}.`)
}

const unexpectedEntries = documentedShapeEntries
  .filter((entry) => !expectedShapeEntries.has(entry))
  .sort()

if (unexpectedEntries.length > 0) {
  failures.push(`README Current Shape documents unknown entries: ${unexpectedEntries.join(", ")}.`)
}

const duplicateEntries = findDuplicates(documentedShapeEntries)

if (duplicateEntries.length > 0) {
  failures.push(`README Current Shape has duplicate entries: ${duplicateEntries.join(", ")}.`)
}

if (failures.length > 0) {
  console.error("Documentation shape check failed:")

  for (const failure of failures) {
    console.error(`- ${failure}`)
  }

  process.exit(1)
}

console.log(
  `Documentation shape check passed for ${documentedShapeEntries.length} app/package entries.`
)
