import { lstatSync, readFileSync } from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"

/** @typedef {Record<string, unknown>} UnknownRecord */
/**
 * @typedef {"awaiting-upstream" | "mitigated" | "remove-planned" | "upgrade-planned"} AdvisoryDisposition
 */
/**
 * @typedef {"build-only" | "development-only" | "runtime-exposed" | "runtime-not-reachable" | "unknown"} AdvisoryReachability
 */
/**
 * @typedef {object} DependencyAdvisoryPolicyEntry
 * @property {AdvisoryDisposition} disposition
 * @property {string[]} evidence
 * @property {string} expiresOn
 * @property {string} fixedVersion
 * @property {string} id
 * @property {string} justification
 * @property {string} owner
 * @property {string} packageName
 * @property {AdvisoryReachability} reachability
 * @property {string} trackingIssue
 */
/**
 * @typedef {object} DependencyAdvisoryPolicy
 * @property {DependencyAdvisoryPolicyEntry[]} advisories
 * @property {1} schemaVersion
 */
/**
 * @typedef {object} AuditDependencyPath
 * @property {string} dependencyPath
 * @property {string} version
 */
/**
 * @typedef {object} NormalizedAuditAdvisory
 * @property {AuditDependencyPath[]} dependencyPaths
 * @property {string} fixedVersion
 * @property {string} id
 * @property {string} packageName
 * @property {string} severity
 * @property {string} title
 * @property {string} url
 */
/** @typedef {"classified-current" | "classified-expired" | "unclassified"} PolicyStatus */
/**
 * @typedef {"fixed-version-mismatch" | "missing" | "owner-path-mismatch" | "package-mismatch" | null} ClassificationIssue
 */
/**
 * @typedef {NormalizedAuditAdvisory & {
 *   classification: DependencyAdvisoryPolicyEntry | null,
 *   classificationIssue: ClassificationIssue,
 *   policyStatus: PolicyStatus
 * }} ReportAdvisory
 */
/**
 * @typedef {object} DependencyAdvisorySummary
 * @property {number} activeAdvisoryCount
 * @property {number} classifiedAdvisoryCount
 * @property {number} critical
 * @property {number} expiredClassificationCount
 * @property {number} high
 * @property {number} inactivePolicyCount
 * @property {number} low
 * @property {number} moderate
 * @property {number} unclassifiedAdvisoryCount
 */
/**
 * @typedef {object} DependencyAdvisoryReport
 * @property {ReportAdvisory[]} advisories
 * @property {unknown} auditSource
 * @property {string} generatedAt
 * @property {{ id: string, packageName: string }[]} inactivePolicies
 * @property {true} nonGating
 * @property {1} schemaVersion
 * @property {DependencyAdvisorySummary} summary
 */
/**
 * @typedef {object} ParsedAuditDocument
 * @property {UnknownRecord} advisories
 * @property {{ vulnerabilities: UnknownRecord }} metadata
 */
/**
 * @typedef {object} CreateReportOptions
 * @property {unknown} auditDocument
 * @property {unknown} auditSource
 * @property {string} [generatedAt]
 * @property {unknown} policyDocument
 */
/**
 * @typedef {object} CliOptions
 * @property {string | undefined} auditJsonPath
 * @property {string} policyPath
 * @property {boolean} pretty
 */
/**
 * @typedef {object} LiveAuditInput
 * @property {unknown} auditDocument
 * @property {{ command: string, exitCode: number | null, kind: "live-network" }} auditSource
 */

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const defaultPolicyPath = path.join(repositoryRoot, "security", "dependency-advisories.json")
/** @type {readonly string[]} */
export const dependencyAuditArguments = ["audit", "--json"]
/** @type {ReadonlySet<string>} */
const allowedDispositions = new Set([
  "awaiting-upstream",
  "mitigated",
  "remove-planned",
  "upgrade-planned",
])
/** @type {ReadonlySet<string>} */
const allowedReachability = new Set([
  "build-only",
  "development-only",
  "runtime-exposed",
  "runtime-not-reachable",
  "unknown",
])
/** @type {ReadonlyMap<string, number>} */
const severityOrder = new Map([
  ["critical", 0],
  ["high", 1],
  ["moderate", 2],
  ["low", 3],
  ["info", 4],
])

/**
 * @param {string} value
 * @returns {value is AdvisoryDisposition}
 */
function isAdvisoryDisposition(value) {
  return allowedDispositions.has(value)
}

/**
 * @param {string} value
 * @returns {value is AdvisoryReachability}
 */
function isAdvisoryReachability(value) {
  return allowedReachability.has(value)
}

/**
 * @param {unknown} value
 * @returns {value is UnknownRecord}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireString(value, field) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${field} must be a non-empty string.`)
  }
  return value
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireIsoDate(value, field) {
  const date = requireString(value, field)
  const parsed = new Date(`${date}T00:00:00Z`)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsed.valueOf()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error(`${field} must be an ISO calendar date.`)
  }
  return date
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {AdvisoryDisposition}
 */
function requireDisposition(value, field) {
  const disposition = requireString(value, field)
  if (!isAdvisoryDisposition(disposition)) {
    throw new Error(`${field} is not supported.`)
  }
  return disposition
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {AdvisoryReachability}
 */
function requireReachability(value, field) {
  const reachability = requireString(value, field)
  if (!isAdvisoryReachability(reachability)) {
    throw new Error(`${field} is not supported.`)
  }
  return reachability
}

/**
 * @param {unknown} document
 * @returns {DependencyAdvisoryPolicy}
 */
export function parseDependencyAdvisoryPolicy(document) {
  if (!isRecord(document) || document.schemaVersion !== 1) {
    throw new Error("Dependency advisory policy must use schemaVersion 1.")
  }
  const rawAdvisories = document.advisories
  if (!Array.isArray(rawAdvisories)) {
    throw new Error("Dependency advisory policy advisories must be an array.")
  }
  const advisoryEntries = /** @type {unknown[]} */ (rawAdvisories)

  const advisories = advisoryEntries.map((entry, index) => {
    const prefix = `advisories[${index}]`
    if (!isRecord(entry)) {
      throw new Error(`${prefix} must be an object.`)
    }

    const id = requireString(entry.id, `${prefix}.id`)
    if (!/^GHSA-[23456789cfghjmpqrvwx]{4}(?:-[23456789cfghjmpqrvwx]{4}){2}$/.test(id)) {
      throw new Error(`${prefix}.id must be a GitHub advisory identifier.`)
    }

    const disposition = requireDisposition(entry.disposition, `${prefix}.disposition`)
    const reachability = requireReachability(entry.reachability, `${prefix}.reachability`)

    const rawEvidence = entry.evidence
    if (!Array.isArray(rawEvidence) || rawEvidence.length === 0) {
      throw new Error(`${prefix}.evidence must contain at least one repository-relative path.`)
    }
    const evidence = /** @type {unknown[]} */ (rawEvidence).map((item) => {
      if (
        typeof item !== "string" ||
        item.length === 0 ||
        path.isAbsolute(item) ||
        path.win32.isAbsolute(item) ||
        item.split(/[\\/]/u).includes("..")
      ) {
        throw new Error(`${prefix}.evidence must contain at least one repository-relative path.`)
      }
      return item
    })

    const owner = requireString(entry.owner, `${prefix}.owner`)
    if (owner !== "repository-maintainers" && !/^(?:apps|packages)\/[^/]+$/.test(owner)) {
      throw new Error(`${prefix}.owner must be a workspace path or repository-maintainers.`)
    }

    return {
      disposition,
      evidence: [...new Set(evidence)].sort((left, right) => left.localeCompare(right)),
      expiresOn: requireIsoDate(entry.expiresOn, `${prefix}.expiresOn`),
      fixedVersion: requireString(entry.fixedVersion, `${prefix}.fixedVersion`),
      id,
      justification: requireString(entry.justification, `${prefix}.justification`),
      owner,
      packageName: requireString(entry.packageName, `${prefix}.packageName`),
      reachability,
      trackingIssue: requireString(entry.trackingIssue, `${prefix}.trackingIssue`),
    }
  })

  const duplicateIds = advisories
    .map(({ id }) => id)
    .filter((id, index, ids) => ids.indexOf(id) !== index)
  if (duplicateIds.length > 0) {
    throw new Error(
      `Dependency advisory policy contains duplicate ids: ${duplicateIds.join(", ")}.`
    )
  }

  return { advisories, schemaVersion: 1 }
}

/**
 * @param {unknown} policyDocument
 * @param {string} evidenceRoot
 * @returns {DependencyAdvisoryPolicy}
 */
export function validateDependencyAdvisoryEvidence(policyDocument, evidenceRoot) {
  const policy = parseDependencyAdvisoryPolicy(policyDocument)
  const missing = policy.advisories.flatMap(({ evidence, id }) =>
    evidence
      .filter((evidencePath) => {
        try {
          const stats = lstatSync(path.resolve(evidenceRoot, evidencePath))
          return !stats.isFile() || stats.isSymbolicLink()
        } catch {
          return true
        }
      })
      .map((evidencePath) => ({ evidencePath, id }))
  )

  if (missing.length > 0) {
    throw new Error(
      `Dependency advisory policy evidence is missing: ${missing
        .map(({ evidencePath, id }) => `${id}:${evidencePath}`)
        .join(", ")}.`
    )
  }

  return policy
}

/**
 * @param {unknown} document
 * @returns {ParsedAuditDocument}
 */
function parseAuditDocument(document) {
  if (!isRecord(document)) {
    throw new Error("pnpm audit did not return the expected advisory document.")
  }
  const advisories = document.advisories
  const metadata = document.metadata
  if (!isRecord(advisories) || !isRecord(metadata)) {
    throw new Error("pnpm audit did not return the expected advisory document.")
  }
  const vulnerabilities = metadata.vulnerabilities
  if (!isRecord(vulnerabilities)) {
    throw new Error("pnpm audit did not return the expected advisory document.")
  }
  return { advisories, metadata: { vulnerabilities } }
}

/**
 * @param {unknown} entry
 * @returns {NormalizedAuditAdvisory}
 */
function normalizeAuditAdvisory(entry) {
  if (!isRecord(entry)) {
    throw new Error("pnpm audit returned a malformed advisory.")
  }

  const id = requireString(entry.github_advisory_id, "audit advisory github_advisory_id")
  const rawFindings = entry.findings
  const findings = Array.isArray(rawFindings)
    ? /** @type {unknown[]} */ (rawFindings).flatMap((finding) => {
        if (!isRecord(finding) || typeof finding.version !== "string") {
          return []
        }
        const rawPaths = finding.paths
        const paths = Array.isArray(rawPaths)
          ? /** @type {unknown[]} */ (rawPaths)
              .filter((item) => typeof item === "string")
              .sort((left, right) => left.localeCompare(right))
          : []
        return paths.map((dependencyPath) => ({
          dependencyPath,
          version: finding.version,
        }))
      })
    : []

  return {
    dependencyPaths: findings,
    fixedVersion: typeof entry.patched_versions === "string" ? entry.patched_versions : "unknown",
    id,
    packageName: requireString(entry.module_name, `audit advisory ${id} module_name`),
    severity: requireString(entry.severity, `audit advisory ${id} severity`),
    title: requireString(entry.title, `audit advisory ${id} title`),
    url:
      typeof entry.url === "string" && entry.url.length > 0
        ? entry.url
        : `https://github.com/advisories/${id}`,
  }
}

/**
 * @param {CreateReportOptions} options
 * @returns {DependencyAdvisoryReport}
 */
export function createDependencyAdvisoryReport({
  auditDocument,
  auditSource,
  generatedAt = new Date().toISOString(),
  policyDocument,
}) {
  const audit = parseAuditDocument(auditDocument)
  const policy = parseDependencyAdvisoryPolicy(policyDocument)
  const policyById = new Map(policy.advisories.map((entry) => [entry.id, entry]))
  const activeIds = new Set()
  const today = generatedAt.slice(0, 10)

  const advisories = Object.values(audit.advisories)
    .map(normalizeAuditAdvisory)
    .map((advisory) => {
      activeIds.add(advisory.id)
      const classification = policyById.get(advisory.id)
      const packageMatches =
        classification !== undefined && classification.packageName === advisory.packageName
      const ownerMatches =
        classification !== undefined &&
        policyOwnerMatchesDependencyPaths(classification.owner, advisory.dependencyPaths)
      const fixedVersionMatches =
        classification !== undefined && classification.fixedVersion === advisory.fixedVersion
      /** @type {PolicyStatus} */
      const policyStatus =
        classification === undefined || !packageMatches || !ownerMatches || !fixedVersionMatches
          ? "unclassified"
          : classification.expiresOn < today
            ? "classified-expired"
            : "classified-current"
      /** @type {ClassificationIssue} */
      const classificationIssue =
        classification === undefined
          ? "missing"
          : !packageMatches
            ? "package-mismatch"
            : !ownerMatches
              ? "owner-path-mismatch"
              : !fixedVersionMatches
                ? "fixed-version-mismatch"
                : null

      return {
        ...advisory,
        classification: packageMatches ? classification : null,
        classificationIssue,
        policyStatus,
      }
    })
    .sort((left, right) => {
      const severityDifference =
        (severityOrder.get(left.severity) ?? 99) - (severityOrder.get(right.severity) ?? 99)
      return severityDifference || left.id.localeCompare(right.id)
    })

  const inactivePolicies = policy.advisories
    .filter(({ id }) => !activeIds.has(id))
    .map(({ id, packageName }) => ({ id, packageName }))
    .sort((left, right) => left.id.localeCompare(right.id))
  const vulnerabilities = audit.metadata.vulnerabilities

  return {
    advisories,
    auditSource,
    generatedAt,
    inactivePolicies,
    nonGating: true,
    schemaVersion: 1,
    summary: {
      activeAdvisoryCount: advisories.length,
      classifiedAdvisoryCount: advisories.filter(
        ({ policyStatus }) => policyStatus !== "unclassified"
      ).length,
      critical: Number(vulnerabilities.critical ?? 0),
      expiredClassificationCount: advisories.filter(
        ({ policyStatus }) => policyStatus === "classified-expired"
      ).length,
      high: Number(vulnerabilities.high ?? 0),
      inactivePolicyCount: inactivePolicies.length,
      low: Number(vulnerabilities.low ?? 0),
      moderate: Number(vulnerabilities.moderate ?? 0),
      unclassifiedAdvisoryCount: advisories.filter(
        ({ policyStatus }) => policyStatus === "unclassified"
      ).length,
    },
  }
}

/**
 * @param {string} owner
 * @param {AuditDependencyPath[]} dependencyPaths
 * @returns {boolean}
 */
function policyOwnerMatchesDependencyPaths(owner, dependencyPaths) {
  if (owner === "repository-maintainers") {
    return true
  }

  const workspacePrefix = `${owner.replaceAll("/", "__")}>`
  return (
    dependencyPaths.length > 0 &&
    dependencyPaths.every(({ dependencyPath }) => dependencyPath.startsWith(workspacePrefix))
  )
}

/**
 * @param {readonly string[]} argv
 * @returns {CliOptions}
 */
function parseArguments(argv) {
  /** @type {CliOptions} */
  const options = {
    auditJsonPath: undefined,
    policyPath: defaultPolicyPath,
    pretty: false,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === "--") {
      continue
    } else if (argument === "--pretty") {
      options.pretty = true
    } else if (argument === "--audit-json" || argument === "--policy") {
      const value = argv[index + 1]
      if (value === undefined) {
        throw new Error(`${argument} requires a path.`)
      }
      if (argument === "--audit-json") {
        options.auditJsonPath = path.resolve(value)
      } else {
        options.policyPath = path.resolve(value)
      }
      index += 1
    } else {
      throw new Error(`Unknown argument: ${argument}`)
    }
  }

  return options
}

/**
 * @param {string} source
 * @returns {unknown}
 */
function parseJson(source) {
  return /** @type {unknown} */ (JSON.parse(source))
}

/** @returns {LiveAuditInput} */
function readLiveAudit() {
  const executable = process.platform === "win32" ? "pnpm.cmd" : "pnpm"
  const result = spawnSync(executable, dependencyAuditArguments, {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  })

  if (result.error) {
    throw result.error
  }
  if (result.stdout.trim().length === 0) {
    throw new Error(`pnpm audit produced no JSON (exit ${result.status ?? "unknown"}).`)
  }

  return {
    auditDocument: parseJson(result.stdout),
    auditSource: {
      command: `pnpm ${dependencyAuditArguments.join(" ")}`,
      exitCode: result.status,
      kind: "live-network",
    },
  }
}

function main() {
  try {
    const options = parseArguments(process.argv.slice(2))
    const policyDocument = parseJson(readFileSync(options.policyPath, "utf8"))
    validateDependencyAdvisoryEvidence(policyDocument, repositoryRoot)
    const auditInput =
      options.auditJsonPath === undefined
        ? readLiveAudit()
        : {
            auditDocument: parseJson(readFileSync(options.auditJsonPath, "utf8")),
            auditSource: {
              kind: "file",
              path: path.relative(repositoryRoot, options.auditJsonPath),
            },
          }
    const report = createDependencyAdvisoryReport({
      ...auditInput,
      policyDocument,
    })
    process.stdout.write(`${JSON.stringify(report, null, options.pretty ? 2 : undefined)}\n`)
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify({
        error: {
          code: "dependency-advisory-report-failed",
          message: error instanceof Error ? error.message : "Dependency advisory report failed.",
        },
        ok: false,
        schemaVersion: 1,
      })}\n`
    )
    process.exitCode = 1
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  main()
}
