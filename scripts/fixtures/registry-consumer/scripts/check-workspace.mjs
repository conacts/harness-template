import fs from "node:fs"
import path from "node:path"

const expectedPackages = new Set([
  "@repo/actions",
  "@repo/logger",
  "@repo/queues",
  "@repo/typescript-config",
  "@repo/vitest-config",
])
const packageRoot = path.resolve("packages")
const packageNames = fs
  .readdirSync(packageRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => JSON.parse(fs.readFileSync(path.join(packageRoot, entry.name, "package.json"))))
  .map((manifest) => manifest.name)

if (
  packageNames.length !== expectedPackages.size ||
  packageNames.some((packageName) => !expectedPackages.has(packageName))
) {
  throw new Error(
    `Unexpected fixture workspaces: ${packageNames
      .sort((left, right) => left.localeCompare(right))
      .join(", ")}`
  )
}

process.stdout.write(`Workspace fixture check passed for ${packageNames.length} packages.\n`)
