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

const packageExpectations = [
  ["packages/actions/package.json", "dependencies", "effect"],
  ["packages/logger/package.json", "dependencies", "evlog"],
  ["packages/queues/package.json", "dependencies", "@vercel/queue"],
]

for (const [manifestPath, dependencyGroup, dependencyName] of packageExpectations) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"))

  if (!manifest[dependencyGroup]?.[dependencyName]) {
    throw new Error(`${manifestPath} lost ${dependencyGroup}.${dependencyName}.`)
  }
}

process.stdout.write("Registry fixture architecture check passed.\n")
