import fs from "node:fs"
import path from "node:path"

/**
 * @typedef {{
 *   dependencies: Record<string, string>,
 *   devDependencies: Record<string, string>,
 *   name: string,
 *   optionalDependencies: Record<string, string>,
 *   peerDependencies: Record<string, string>,
 *   workspace: string,
 * }} FixturePackageExpectation
 * @typedef {{
 *   forbiddenContentMarkers: string[],
 *   installedTargets: string[],
 *   packages: FixturePackageExpectation[],
 * }} FixtureExpectations
 */

const expectations = readExpectations()
const expectedCatalog = 'export const fixtureActionCatalog = "consumer-owned-root-catalog"\n'
const catalog = fs.readFileSync("actions.manifest.ts", "utf8")
/** @type {readonly ("dependencies" | "devDependencies" | "optionalDependencies" | "peerDependencies")[]} */
const dependencyGroups = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
]

if (catalog !== expectedCatalog) {
  throw new Error("Registry installation overwrote the consumer action catalog.")
}

for (const forbiddenPath of ["apps", "turbo/generators", "packages/api", "packages/journeys"]) {
  if (fs.existsSync(path.resolve(forbiddenPath))) {
    throw new Error(`Registry installation created a forbidden path: ${forbiddenPath}.`)
  }
}

for (const packageExpectation of expectations.packages) {
  const manifestPath = `${packageExpectation.workspace}/package.json`
  const manifest = readJsonFile(manifestPath)

  for (const dependencyGroup of dependencyGroups) {
    const actual = readRecordProperty(manifest, dependencyGroup)
    const expected = packageExpectation[dependencyGroup]

    if (JSON.stringify(sortRecord(actual)) !== JSON.stringify(sortRecord(expected))) {
      throw new Error(`${manifestPath} changed its ${dependencyGroup} contract.`)
    }
  }
}

for (const target of expectations.installedTargets) {
  const targetPath = path.resolve(target)
  const stat = fs.lstatSync(targetPath)

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Registry target is not an owned regular file: ${target}.`)
  }
}

const fixtureFiles = walkFixture(".")
const allowedPackProvenance = new Set(
  expectations.installedTargets.filter((target) =>
    /^\.harness\/registry\/pack-[a-z0-9]+(?:-[a-z0-9]+)*\.source\.json$/.test(target)
  )
)

for (const entry of fixtureFiles) {
  const baseName = path.posix.basename(entry)
  const lowerBaseName = baseName.toLowerCase()
  const lowerEntry = entry.toLowerCase()
  const isAllowedPackProvenance = allowedPackProvenance.has(entry)
  const isCredentialOrDump =
    [
      ".netrc",
      ".npmrc",
      ".pypirc",
      "auth.json",
      "client-secret.json",
      "cookies",
      "cookies.json",
      "credentials.json",
      "id_ed25519",
      "id_rsa",
      "secret.json",
      "secrets.json",
      "service-account.json",
      "storage-state.json",
    ].includes(lowerBaseName) ||
    [
      ".bak",
      ".db",
      ".dump",
      ".jks",
      ".kdbx",
      ".key",
      ".keystore",
      ".p12",
      ".pem",
      ".pfx",
      ".sqlite",
      ".sqlite3",
      ".swo",
      ".swp",
    ].some((extension) => lowerBaseName.endsWith(extension))
  const entersForbiddenDirectory = [
    ".codex/",
    ".evlog/",
    ".experiments/",
    ".git/",
    ".repos/",
    ".vercel/",
  ].some((prefix) => lowerEntry.startsWith(prefix))

  if (
    lowerBaseName === ".env" ||
    lowerBaseName.startsWith(".env.") ||
    lowerBaseName.endsWith("~") ||
    isCredentialOrDump ||
    entersForbiddenDirectory ||
    (lowerEntry.startsWith(".harness/") && !isAllowedPackProvenance)
  ) {
    throw new Error(`Registry fixture contains forbidden environment or runtime state: ${entry}.`)
  }
}

for (const entry of fixtureFiles) {
  if (entry === "registry-fixture-expectations.json") {
    continue
  }
  const source = fs.readFileSync(path.resolve(entry), "utf8")

  if (expectations.forbiddenContentMarkers.some((marker) => source.includes(marker))) {
    throw new Error(`Registry fixture contains a forbidden parent-worktree reference: ${entry}.`)
  }
}

process.stdout.write("Registry fixture architecture check passed.\n")

/**
 * @param {unknown} value
 * @param {string} property
 * @returns {Record<string, string>}
 */
function readRecordProperty(value, property) {
  if (!isUnknownRecord(value) || !(property in value)) {
    return {}
  }
  const propertyValue = value[property]
  if (!isUnknownRecord(propertyValue)) {
    throw new Error(`${property} must be a plain object.`)
  }
  /** @type {Record<string, string>} */
  const result = {}
  for (const [key, entry] of Object.entries(propertyValue)) {
    if (typeof entry !== "string") {
      throw new Error(`${property} values must be strings.`)
    }
    result[key] = entry
  }
  return result
}

/** @param {Record<string, string>} value */
function sortRecord(value) {
  return Object.fromEntries(
    Object.entries(value).sort(([left], [right]) => compareText(left, right))
  )
}

/** @returns {FixtureExpectations} */
function readExpectations() {
  const input = readJsonFile("registry-fixture-expectations.json")

  if (
    !isUnknownRecord(input) ||
    !("schemaVersion" in input) ||
    input.schemaVersion !== 1 ||
    !("packages" in input) ||
    !Array.isArray(input.packages) ||
    !("installedTargets" in input) ||
    !Array.isArray(input.installedTargets) ||
    !("forbiddenContentMarkers" in input) ||
    !Array.isArray(input.forbiddenContentMarkers)
  ) {
    throw new Error("Registry fixture expectations are invalid.")
  }

  /** @type {FixturePackageExpectation[]} */
  const packages = []
  for (const candidate of input.packages) {
    const entry = /** @type {unknown} */ (candidate)
    if (
      !isUnknownRecord(entry) ||
      !("name" in entry) ||
      typeof entry.name !== "string" ||
      !("workspace" in entry) ||
      typeof entry.workspace !== "string"
    ) {
      throw new Error("Registry fixture package expectation is invalid.")
    }

    packages.push({
      dependencies: readRecordProperty(entry, "dependencies"),
      devDependencies: readRecordProperty(entry, "devDependencies"),
      name: entry.name,
      optionalDependencies: readRecordProperty(entry, "optionalDependencies"),
      peerDependencies: readRecordProperty(entry, "peerDependencies"),
      workspace: entry.workspace,
    })
  }
  /** @type {string[]} */
  const installedTargets = []
  for (const candidate of input.installedTargets) {
    installedTargets.push(requireRelativePath(/** @type {unknown} */ (candidate)))
  }
  /** @type {string[]} */
  const forbiddenContentMarkers = []
  for (const candidate of input.forbiddenContentMarkers) {
    const marker = /** @type {unknown} */ (candidate)
    if (typeof marker !== "string" || marker.length === 0) {
      throw new Error("Registry fixture forbidden content marker is invalid.")
    }
    forbiddenContentMarkers.push(marker)
  }

  return { forbiddenContentMarkers, installedTargets, packages }
}

/** @param {unknown} value */
function requireRelativePath(value) {
  const segments = typeof value === "string" ? value.split("/") : []

  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.includes("\\") ||
    value.includes("\0") ||
    path.posix.isAbsolute(value) ||
    /^[a-z]:/i.test(value) ||
    path.posix.normalize(value) !== value ||
    segments.some((segment) => !isPortablePathSegment(segment))
  ) {
    throw new Error("Registry fixture expected target path is invalid.")
  }

  return value
}

/** @param {string} segment */
function isPortablePathSegment(segment) {
  return (
    segment.length > 0 &&
    segment !== "." &&
    segment !== ".." &&
    !segment.endsWith(".") &&
    !segment.endsWith(" ") &&
    !hasWindowsInvalidPathCharacter(segment) &&
    !/^(?:aux|con|nul|prn|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(segment)
  )
}

/** @param {string} value */
function hasWindowsInvalidPathCharacter(value) {
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]

    if (
      character !== undefined &&
      (character.charCodeAt(0) <= 31 || ["<", ">", ":", '"', "|", "?", "*"].includes(character))
    ) {
      return true
    }
  }

  return false
}

/**
 * @param {string} root
 * @returns {string[]}
 */
function walkFixture(root) {
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.name !== "node_modules" && entry.name !== ".turbo")
    .flatMap((entry) => {
      const entryPath = path.posix.join(root === "." ? "" : root, entry.name)
      requireRelativePath(entryPath)

      if (entry.isSymbolicLink()) {
        throw new Error(`Registry fixture must not contain symlinks: ${entryPath}.`)
      }
      if (entry.isDirectory()) {
        return walkFixture(entryPath)
      }
      return entry.isFile() ? [entryPath] : []
    })
    .sort(compareText)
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
