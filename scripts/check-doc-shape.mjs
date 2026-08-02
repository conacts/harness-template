import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { collectAgentGuidanceFailures } from "./check-agent-guidance.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const readmePath = path.join(root, "README.md")
const queuesDocPath = path.join(root, "docs/harness/queues.md")
const workspaceRoots = ["apps", "packages"]
const allowedDocOnlyShapeEntries = new Set(["packages/observability"])

/** @param {string} workspaceRoot */
function listWorkspaceDirectories(workspaceRoot) {
  const absoluteRoot = path.join(root, workspaceRoot)

  return readdirSync(absoluteRoot)
    .map((name) => `${workspaceRoot}/${name}`)
    .filter((relativeDirectory) => existsSync(path.join(root, relativeDirectory, "package.json")))
    .sort((left, right) => left.localeCompare(right))
}

function readCurrentShapeSection() {
  const readme = readFileSync(readmePath, "utf8")
  const match = /^## Current Shape\n(?<section>[\s\S]*?)^## Commands$/m.exec(readme)

  if (match?.groups?.section === undefined || match.groups.section.length === 0) {
    throw new Error("README.md is missing a `## Current Shape` section before `## Commands`.")
  }

  return match.groups.section
}

/** @param {string} section */
function collectDocumentedShapeEntries(section) {
  /** @type {string[]} */
  const entries = []
  for (const match of section.matchAll(/^- `((?:apps|packages)\/[^`]+)`:/gm)) {
    if (match[1] !== undefined) {
      entries.push(match[1])
    }
  }
  return entries
}

/** @param {readonly string[]} values */
function findDuplicates(values) {
  /** @type {Set<string>} */
  const seen = new Set()
  /** @type {Set<string>} */
  const duplicates = new Set()

  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value)
      continue
    }

    seen.add(value)
  }

  return [...duplicates].sort((left, right) => left.localeCompare(right))
}

const workspaceShapeEntries = workspaceRoots.flatMap(listWorkspaceDirectories)
const expectedShapeEntries = new Set([...workspaceShapeEntries, ...allowedDocOnlyShapeEntries])
const documentedShapeEntries = collectDocumentedShapeEntries(readCurrentShapeSection())
const documentedShapeEntrySet = new Set(documentedShapeEntries)
/** @type {string[]} */
const failures = collectAgentGuidanceFailures(root)
const queuesDoc = readFileSync(queuesDocPath, "utf8")
const asyncInventory = /^## Async Side-Effect Inventory\n(?<section>[\s\S]*?)^## Consuming$/m.exec(
  queuesDoc
)?.groups?.section

if (asyncInventory === undefined || asyncInventory.length === 0) {
  failures.push("docs/harness/queues.md is missing the Async Side-Effect Inventory.")
} else {
  const aiRow = /^\| AI \(`packages\/ai`\) \|.*$/m.exec(asyncInventory)?.[0]
  const authRow = /^\| Auth \(`packages\/auth`\) \|.*$/m.exec(asyncInventory)?.[0]
  const emailRow = /^\| Email \(`packages\/email`\) \|.*$/m.exec(asyncInventory)?.[0]
  const paymentsRow = /^\| Payments \(`packages\/payments`\) \|.*$/m.exec(asyncInventory)?.[0]

  if (
    aiRow?.includes("maxRetries") !== true ||
    !aiRow.includes("SDK-internal retries") ||
    !aiRow.includes("does not automatically replay or create another generation")
  ) {
    failures.push(
      "Async Side-Effect Inventory must distinguish AI SDK retries from package-owned generation replay."
    )
  }

  if (
    !asyncInventory.includes("`required non-atomic audit`") ||
    authRow?.includes("organization.profile.updated") !== true ||
    !authRow.includes("@repo/email") ||
    !authRow.includes("`required non-atomic audit`") ||
    !authRow.includes("`recomputable/direct`")
  ) {
    failures.push(
      "Async Side-Effect Inventory must classify Auth invitation delivery and required non-atomic profile audit boundaries."
    )
  }

  if (emailRow?.includes("`packages/auth` owns") !== true) {
    failures.push("Async Side-Effect Inventory must name Auth as the email recovery owner.")
  }

  if (
    paymentsRow?.includes("providerless checkout intent") !== true ||
    !paymentsRow.includes("Customer provisioning calls Stripe before the local customer") ||
    !paymentsRow.includes("provider-before-record") ||
    !paymentsRow.includes("organization-scoped Stripe customer idempotency key") ||
    !paymentsRow.includes("refetches and reuses") ||
    !paymentsRow.includes("create conflict") ||
    !paymentsRow.includes("no local customer or checkout intent") ||
    !paymentsRow.includes("matching Session retry reuses") ||
    !paymentsRow.includes("idempotency key") ||
    !paymentsRow.includes("`transactional write`; `recomputable/direct`") ||
    paymentsRow.includes("unresolved provider-to-record handoff") ||
    paymentsRow.includes("HAR-89")
  ) {
    failures.push(
      "Async Side-Effect Inventory must distinguish Payments customer provisioning recovery from the providerless Checkout intent."
    )
  }
}

for (const entry of allowedDocOnlyShapeEntries) {
  if (!existsSync(path.join(root, entry))) {
    failures.push(`README shape allowlist entry ${entry} does not exist.`)
  }
}

const missingEntries = [...expectedShapeEntries]
  .filter((entry) => !documentedShapeEntrySet.has(entry))
  .sort((left, right) => left.localeCompare(right))

if (missingEntries.length > 0) {
  failures.push(`README Current Shape is missing: ${missingEntries.join(", ")}.`)
}

const unexpectedEntries = documentedShapeEntries
  .filter((entry) => !expectedShapeEntries.has(entry))
  .sort((left, right) => left.localeCompare(right))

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
  `Documentation shape check passed for ${documentedShapeEntries.length} app/package entries and the agent guidance map.`
)
