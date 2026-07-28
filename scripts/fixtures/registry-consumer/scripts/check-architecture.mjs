import fs from "node:fs"
import path from "node:path"

const expectedCatalog = 'export const fixtureActionCatalog = "consumer-owned-root-catalog"\n'
const catalog = fs.readFileSync("actions.manifest.ts", "utf8")

if (catalog !== expectedCatalog) {
  throw new Error("Registry installation overwrote the consumer action catalog.")
}

for (const forbiddenPath of [
  ".env",
  ".env.local",
  "apps/api",
  "apps/cli",
  "packages/api",
  "packages/journeys",
  "turbo/generators",
]) {
  if (fs.existsSync(path.resolve(forbiddenPath))) {
    throw new Error(`Registry installation created a forbidden path: ${forbiddenPath}`)
  }
}

/** @type {Array<readonly [string, string, string]>} */
const packageExpectations = [
  ["packages/actions/package.json", "dependencies", "effect"],
  ["packages/logger/package.json", "dependencies", "evlog"],
  ["packages/queues/package.json", "dependencies", "@vercel/queue"],
]

for (const [manifestPath, dependencyGroup, dependencyName] of packageExpectations) {
  /** @type {unknown} */
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
  const dependencyRecord = readRecordProperty(manifest, dependencyGroup)

  const dependencySpecifier = dependencyRecord[dependencyName]
  if (typeof dependencySpecifier !== "string" || dependencySpecifier.length === 0) {
    throw new Error(`${manifestPath} lost ${dependencyGroup}.${dependencyName}.`)
  }
}

process.stdout.write("Registry fixture architecture check passed.\n")

/**
 * @param {unknown} value
 * @param {string} property
 * @returns {Record<string, unknown>}
 */
function readRecordProperty(value, property) {
  if (typeof value !== "object" || value === null || !(property in value)) {
    return {}
  }
  /** @type {unknown} */
  const propertyValue = value[property]
  if (typeof propertyValue !== "object" || propertyValue === null || Array.isArray(propertyValue)) {
    return {}
  }
  return Object.fromEntries(Object.entries(propertyValue))
}
