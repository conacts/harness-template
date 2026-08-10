import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { checkRuntimeFreeEntrypoints } from "./runtime-free-entrypoints.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const ignoredDirectories = new Set([
  ".cache",
  ".git",
  ".harness",
  ".next",
  ".nitro",
  ".output",
  ".agents",
  ".repos",
  ".turbo",
  ".vercel",
  "coverage",
  "dist",
  "node_modules",
])

/**
 * @param {string} directory
 * @returns {string[]}
 */
function walkFiles(directory) {
  const entries = readDirectoryEntries(directory)

  return entries.flatMap((entry) => {
    if (ignoredDirectories.has(entry)) {
      return []
    }

    const absolutePath = path.join(directory, entry)
    const stat = statPath(absolutePath)

    if (stat === null) {
      return []
    }

    if (stat.isDirectory()) {
      return walkFiles(absolutePath)
    }

    return absolutePath
  })
}

/** @param {unknown} error */
function isMissingPathError(error) {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  )
}

/** @param {string} directory */
function readDirectoryEntries(directory) {
  try {
    return readdirSync(directory)
  } catch (error) {
    if (isMissingPathError(error)) {
      return []
    }

    throw error
  }
}

/** @param {string} absolutePath */
function statPath(absolutePath) {
  try {
    return statSync(absolutePath)
  } catch (error) {
    if (isMissingPathError(error)) {
      return null
    }

    throw error
  }
}

function listPackageDirectories() {
  const packagesRoot = path.join(root, "packages")

  return readdirSync(packagesRoot)
    .map((name) => path.join(packagesRoot, name))
    .filter((absolutePath) => existsSync(path.join(absolutePath, "package.json")))
}

/** @param {string} absolutePath */
function relative(absolutePath) {
  return path.relative(root, absolutePath)
}

/** @param {string} absolutePath */
function readText(absolutePath) {
  return readFileSync(absolutePath, "utf8")
}

/** @param {string} relativePath */
function isTypeScriptSource(relativePath) {
  return /\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

/** @param {string} relativePath */
function isTestSource(relativePath) {
  return /\.(test|spec)\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

/** @param {string} relativePath */
function isPackageServiceTransactionPath(relativePath) {
  return /^packages\/[^/]+\/src\/service\/transactions\/.+\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(
    relativePath
  )
}

/** @param {string} relativePath */
function isPackageSourcePath(relativePath) {
  return /^packages\/[^/]+\/src\/.+\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

/** @param {string} relativePath */
function isPackageAuditImplementationPath(relativePath) {
  return /^packages\/(?:audit\/src\/|[^/]+\/src\/audit\/)/.test(relativePath)
}

/** @param {string} sourceText */
function hasRequiredAuditWrite(sourceText) {
  return (
    /\brecord[A-Za-z0-9]+AuditEffect\s*\(/.test(sourceText) ||
    /\.recordAuditEventEffect\s*\(/.test(sourceText)
  )
}

/** @param {string} sourceText */
function usesLifecycleTransactionRunner(sourceText) {
  return /\brunLifecycleTransactionEffect\b/.test(sourceText)
}

/** @param {string} sourceText */
function hasRequiredAuditOutsideTransactionException(sourceText) {
  return /architecture-allow\s+required-audit-outside-transaction\b/.test(sourceText)
}

function checkCapabilityFolders() {
  /** @type {string[]} */
  const failures = []

  for (const packageDirectory of listPackageDirectories()) {
    for (const capability of ["audit", "queues"]) {
      const capabilityDirectory = path.join(packageDirectory, "src", capability)

      if (!existsSync(capabilityDirectory)) {
        continue
      }

      const files = walkFiles(capabilityDirectory)
        .map(relative)
        .filter((file) => /\.(ts|tsx)$/.test(file))
      const behaviorFiles = files.filter((file) => !file.endsWith("/index.ts"))

      if (behaviorFiles.length === 0) {
        failures.push(
          `${relative(capabilityDirectory)} exists without behavior files. Add real ${capability} behavior or remove the folder.`
        )
      }
    }
  }

  return failures
}

function checkTransactionBoundaries() {
  /** @type {string[]} */
  const failures = []

  for (const absolutePath of walkFiles(root)) {
    const relativePath = relative(absolutePath)

    if (!isTypeScriptSource(relativePath)) {
      continue
    }

    if (/^packages\/[^/]+\/src\/repository\/transactions\//.test(relativePath)) {
      failures.push(
        `${relativePath} places transaction runner code under repository/transactions. Keep transaction runners in service/transactions/ next to the owning lifecycle service.`
      )
    }
  }

  return failures
}

function checkRequiredAuditWritesUseTransactions() {
  /** @type {string[]} */
  const failures = []

  for (const absolutePath of walkFiles(root)) {
    const relativePath = relative(absolutePath)

    if (!isPackageSourcePath(relativePath)) {
      continue
    }

    if (isTestSource(relativePath)) {
      continue
    }

    if (
      isPackageAuditImplementationPath(relativePath) ||
      isPackageServiceTransactionPath(relativePath)
    ) {
      continue
    }

    const sourceText = readText(absolutePath)

    if (!hasRequiredAuditWrite(sourceText)) {
      continue
    }

    if (usesLifecycleTransactionRunner(sourceText)) {
      continue
    }

    if (hasRequiredAuditOutsideTransactionException(sourceText)) {
      continue
    }

    failures.push(
      `${relativePath} records package audit outside a lifecycle transaction runner. Required audit writes should happen inside runLifecycleTransactionEffect, or the file must document a deliberate fail-loud/non-atomic exception with architecture-allow required-audit-outside-transaction.`
    )
  }

  return failures
}

function checkNoPackageImportsApps() {
  /** @type {string[]} */
  const failures = []
  const importPattern =
    /\bfrom\s+["'](?:\.\.\/)*apps\/|import\(["'](?:\.\.\/)*apps\/|from\s+["']@repo\/apps\//

  for (const packageDirectory of listPackageDirectories()) {
    for (const absolutePath of walkFiles(path.join(packageDirectory, "src"))) {
      const relativePath = relative(absolutePath)

      if (!isTypeScriptSource(relativePath)) {
        continue
      }

      if (importPattern.test(readText(absolutePath))) {
        failures.push(
          `${relativePath} imports app runtime code. Packages must not depend on apps/*.`
        )
      }
    }
  }

  return failures
}

const failures = [
  ...checkCapabilityFolders(),
  ...checkTransactionBoundaries(),
  ...checkRequiredAuditWritesUseTransactions(),
  ...checkNoPackageImportsApps(),
]

const runtimeFreeEntrypoints = checkRuntimeFreeEntrypoints({ root })

for (const diagnostic of runtimeFreeEntrypoints.failures) {
  failures.push(JSON.stringify({ kind: "runtime-free-entrypoint", ...diagnostic }))
}

if (failures.length > 0) {
  console.error("Architecture contract check failed:")

  for (const failure of failures) {
    console.error(`- ${failure}`)
  }

  process.exit(1)
}

console.log(
  JSON.stringify({
    kind: "runtime-free-entrypoints",
    exceptions: runtimeFreeEntrypoints.exceptions,
    ok: true,
    probes: runtimeFreeEntrypoints.probes,
    trackedExceptions: runtimeFreeEntrypoints.trackedExceptions,
  })
)
console.log("Architecture contract check passed.")
