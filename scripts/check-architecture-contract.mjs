import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const ignoredDirectories = new Set([
  ".cache",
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
const envReadAllowlist = [
  /^apps\/api\/nitro\.config\.ts$/,
  /^apps\/api\/scripts\/build-vercel-queue-consumers\.mjs$/,
  /^apps\/api\/src\/e2e\/testing\/.+\.ts$/,
  /^apps\/api\/src\/server\.ts$/,
  /^packages\/auth\/src\/.+\.test\.ts$/,
  /^packages\/db\/src\/client\.ts$/,
  /^packages\/deployment\/src\/vercel\.ts$/,
  /^packages\/feature-flags\/src\/keys\.ts$/,
  /^packages\/harness\/src\/.+\.ts$/,
  /^packages\/journeys\/src\/run-e2e\.ts$/,
  /^scripts\/.+\.mjs$/,
]

function walkFiles(directory) {
  if (!existsSync(directory)) {
    return []
  }

  return readdirSync(directory).flatMap((entry) => {
    const absolutePath = path.join(directory, entry)
    const stat = statSync(absolutePath)

    if (stat.isDirectory()) {
      if (ignoredDirectories.has(entry)) {
        return []
      }

      return walkFiles(absolutePath)
    }

    return absolutePath
  })
}

function listPackageDirectories() {
  const packagesRoot = path.join(root, "packages")

  return readdirSync(packagesRoot)
    .map((name) => path.join(packagesRoot, name))
    .filter((absolutePath) => existsSync(path.join(absolutePath, "package.json")))
}

function relative(absolutePath) {
  return path.relative(root, absolutePath)
}

function readText(absolutePath) {
  return readFileSync(absolutePath, "utf8")
}

function isTypeScriptSource(relativePath) {
  return /\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

function isTestSource(relativePath) {
  return /\.(test|spec)\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

function isPackageServiceTransactionPath(relativePath) {
  return /^packages\/[^/]+\/src\/service\/transactions\/.+\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(
    relativePath
  )
}

function isPackageSourcePath(relativePath) {
  return /^packages\/[^/]+\/src\/.+\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

function isDbTransactionPath(relativePath) {
  return /^packages\/db\/src\/transaction\/.+\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}

function isPackageAuditImplementationPath(relativePath) {
  return (
    relativePath.startsWith("packages/audit/src/") ||
    /^packages\/[^/]+\/src\/audit\//.test(relativePath)
  )
}

function isRepositoryPath(relativePath) {
  return /^packages\/[^/]+\/src\/repository(?:\/|\.ts$)/.test(relativePath)
}

function hasTransactionRunnerImport(sourceText) {
  if (!/from\s+["']@repo\/db\/transaction["']/.test(sourceText)) {
    return false
  }

  return /\brunDatabaseTransaction(?:Effect|WithEffect)\b/.test(sourceText)
}

function hasRequiredAuditWrite(sourceText) {
  return (
    /\brecord[A-Za-z0-9]+AuditEffect\s*\(/.test(sourceText) ||
    /\.recordAuditEventEffect\s*\(/.test(sourceText)
  )
}

function usesLifecycleTransactionRunner(sourceText) {
  return /\brunLifecycleTransactionEffect\b/.test(sourceText)
}

function hasRequiredAuditOutsideTransactionException(sourceText) {
  return /architecture-allow\s+required-audit-outside-transaction\b/.test(sourceText)
}

function checkCapabilityFolders() {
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

    const sourceText = readText(absolutePath)

    if (!hasTransactionRunnerImport(sourceText)) {
      continue
    }

    if (isTestSource(relativePath)) {
      continue
    }

    if (isRepositoryPath(relativePath)) {
      failures.push(
        `${relativePath} imports database transaction runners from a repository module. Repositories should accept executors but must not open transactions.`
      )
      continue
    }

    if (isDbTransactionPath(relativePath) || isPackageServiceTransactionPath(relativePath)) {
      continue
    }

    failures.push(
      `${relativePath} imports database transaction runners outside packages/*/src/service/transactions or tests. Transactional functions belong beside the service lifecycle that owns the state transition.`
    )
  }

  return failures
}

function checkRequiredAuditWritesUseTransactions() {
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

function checkRawEnvironmentReads() {
  const failures = []

  for (const absolutePath of walkFiles(root)) {
    const relativePath = relative(absolutePath)

    if (!isTypeScriptSource(relativePath)) {
      continue
    }

    if (relativePath.endsWith("/env.ts") || relativePath.endsWith("/env.mts")) {
      continue
    }

    if (!readText(absolutePath).includes("process.env")) {
      continue
    }

    if (envReadAllowlist.some((pattern) => pattern.test(relativePath))) {
      continue
    }

    failures.push(
      `${relativePath} reads process.env outside an env contract. Move the read to env.ts or add a documented architecture-check exception.`
    )
  }

  return failures
}

const failures = [
  ...checkCapabilityFolders(),
  ...checkTransactionBoundaries(),
  ...checkRequiredAuditWritesUseTransactions(),
  ...checkNoPackageImportsApps(),
  ...checkRawEnvironmentReads(),
]

if (failures.length > 0) {
  console.error("Architecture contract check failed:")

  for (const failure of failures) {
    console.error(`- ${failure}`)
  }

  process.exit(1)
}

console.log("Architecture contract check passed.")
