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
  .map((entry) => readPackageName(path.join(packageRoot, entry.name, "package.json")))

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

/** @param {string} manifestPath */
function readPackageName(manifestPath) {
  /** @type {unknown} */
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
  if (
    typeof manifest !== "object" ||
    manifest === null ||
    !("name" in manifest) ||
    typeof manifest.name !== "string"
  ) {
    throw new Error(`${manifestPath} has no package name.`)
  }
  return manifest.name
}
