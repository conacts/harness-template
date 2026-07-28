import fs from "node:fs"
import path from "node:path"

/** @typedef {{ name: string }} WorkspaceExpectation */

const expectations = readExpectations()
const expectedPackages = new Set(expectations.packages.map((entry) => entry.name))
const packageRoot = path.resolve("packages")
const packageEntries = fs.readdirSync(packageRoot, { withFileTypes: true })

for (const entry of packageEntries) {
  if (entry.isSymbolicLink()) {
    throw new Error(`Registry fixture workspace must not be a symlink: packages/${entry.name}`)
  }
}

const packageNames = packageEntries
  .filter((entry) => entry.isDirectory())
  .map((entry) => readPackageName(path.join(packageRoot, entry.name, "package.json")))
const uniquePackageNames = new Set(packageNames)

if (
  packageNames.length !== expectedPackages.size ||
  packageNames.length !== uniquePackageNames.size ||
  packageNames.some((packageName) => !expectedPackages.has(packageName))
) {
  throw new Error(`Unexpected fixture workspaces: ${packageNames.sort(compareText).join(", ")}`)
}

process.stdout.write(`Workspace fixture check passed for ${packageNames.length} packages.\n`)

/** @param {string} manifestPath @returns {string} */
function readPackageName(manifestPath) {
  const manifest = readJsonFile(manifestPath)
  if (!isUnknownRecord(manifest) || !("name" in manifest) || typeof manifest.name !== "string") {
    throw new Error(`${manifestPath} has no package name.`)
  }
  return manifest.name
}

/** @returns {{ packages: WorkspaceExpectation[] }} */
function readExpectations() {
  const input = readJsonFile("registry-fixture-expectations.json")

  if (
    !isUnknownRecord(input) ||
    !("schemaVersion" in input) ||
    input.schemaVersion !== 1 ||
    !("packages" in input) ||
    !Array.isArray(input.packages)
  ) {
    throw new Error("Registry fixture expectations are invalid.")
  }

  /** @type {WorkspaceExpectation[]} */
  const packages = []
  for (const candidate of input.packages) {
    const entry = /** @type {unknown} */ (candidate)
    if (
      !isUnknownRecord(entry) ||
      !("name" in entry) ||
      typeof entry.name !== "string" ||
      entry.name.length === 0
    ) {
      throw new Error("Registry fixture package expectation is invalid.")
    }

    packages.push({ name: entry.name })
  }

  if (
    packages.length === 0 ||
    new Set(packages.map((entry) => entry.name)).size !== packages.length
  ) {
    throw new Error("Registry fixture expected package names must be non-empty and unique.")
  }

  return { packages }
}

/** @param {string} filePath @returns {unknown} */
function readJsonFile(filePath) {
  return /** @type {unknown} */ (JSON.parse(fs.readFileSync(filePath, "utf8")))
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** @param {string} left @param {string} right */
function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0
}
