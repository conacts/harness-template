import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  createDependencyAdvisoryReport,
  dependencyAuditArguments,
  parseDependencyAdvisoryPolicy,
  validateDependencyAdvisoryEvidence,
} from "./dependency-advisory-report.mjs"

const reportScript = fileURLToPath(new URL("./dependency-advisory-report.mjs", import.meta.url))

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * @param {string} source
 * @returns {{ nonGating: unknown, summary: Record<string, unknown> }}
 */
function parseCliReport(source) {
  const report = /** @type {unknown} */ (JSON.parse(source))
  if (!isRecord(report) || !isRecord(report.summary)) {
    throw new Error("CLI did not return a dependency advisory report.")
  }
  return {
    nonGating: report.nonGating,
    summary: report.summary,
  }
}

void test("live audit covers production and repository tooling dependencies", () => {
  assert.deepEqual(dependencyAuditArguments, ["audit", "--json"])
  assert.equal(dependencyAuditArguments.includes("--prod"), false)
})

function createAuditDocument() {
  return {
    advisories: {
      1: {
        findings: [{ paths: ["apps__app>next>postcss"], version: "8.4.31" }],
        github_advisory_id: "GHSA-qx2v-qp2m-jg93",
        module_name: "postcss",
        patched_versions: ">=8.5.10",
        severity: "moderate",
        title: "PostCSS advisory",
        url: "https://github.com/advisories/GHSA-qx2v-qp2m-jg93",
      },
      2: {
        findings: [{ paths: ["packages__ui>ansi-to-react>linkify-it"], version: "3.0.3" }],
        github_advisory_id: "GHSA-v245-v573-v5vm",
        module_name: "linkify-it",
        patched_versions: ">=5.0.2",
        severity: "high",
        title: "linkify-it advisory",
        url: "https://github.com/advisories/GHSA-v245-v573-v5vm",
      },
    },
    metadata: {
      vulnerabilities: {
        critical: 0,
        high: 1,
        info: 0,
        low: 0,
        moderate: 1,
      },
    },
  }
}

function createPolicyDocument() {
  return {
    advisories: [
      {
        disposition: "awaiting-upstream",
        evidence: ["apps/app/package.json"],
        expiresOn: "2026-08-27",
        fixedVersion: ">=8.5.10",
        id: "GHSA-qx2v-qp2m-jg93",
        justification: "Next.js owns the affected build-only dependency.",
        owner: "apps/app",
        packageName: "postcss",
        reachability: "build-only",
        trackingIssue: "https://linear.app/coldets/issue/HAR-63",
      },
      {
        disposition: "upgrade-planned",
        evidence: ["packages/auth/package.json"],
        expiresOn: "2026-08-27",
        fixedVersion: ">=0.25.0",
        id: "GHSA-67mh-4wv8-2f99",
        justification: "The upstream dependency chain has an available update.",
        owner: "packages/auth",
        packageName: "esbuild",
        reachability: "development-only",
        trackingIssue: "https://linear.app/coldets/issue/HAR-63",
      },
    ],
    schemaVersion: 1,
  }
}

void test("report attaches current classifications and exposes unclassified and inactive entries", () => {
  const report = createDependencyAdvisoryReport({
    auditDocument: createAuditDocument(),
    auditSource: { kind: "test" },
    generatedAt: "2026-07-27T12:00:00.000Z",
    policyDocument: createPolicyDocument(),
  })

  assert.equal(report.nonGating, true)
  assert.deepEqual(report.summary, {
    activeAdvisoryCount: 2,
    classifiedAdvisoryCount: 1,
    critical: 0,
    expiredClassificationCount: 0,
    high: 1,
    inactivePolicyCount: 1,
    low: 0,
    moderate: 1,
    unclassifiedAdvisoryCount: 1,
  })
  assert.equal(report.advisories[0].id, "GHSA-v245-v573-v5vm")
  assert.equal(report.advisories[0].policyStatus, "unclassified")
  assert.equal(report.advisories[1].policyStatus, "classified-current")
  assert.deepEqual(report.inactivePolicies, [
    {
      id: "GHSA-67mh-4wv8-2f99",
      packageName: "esbuild",
    },
  ])
})

void test("policy rejects duplicate advisory identifiers", () => {
  const policy = createPolicyDocument()
  policy.advisories.push({ ...policy.advisories[0] })

  assert.throws(
    () => parseDependencyAdvisoryPolicy(policy),
    /Dependency advisory policy contains duplicate ids/
  )
})

void test("policy rejects impossible expiry dates", () => {
  const policy = createPolicyDocument()
  policy.advisories[0].expiresOn = "2026-02-31"

  assert.throws(
    () => parseDependencyAdvisoryPolicy(policy),
    /advisories\[0\]\.expiresOn must be an ISO calendar date/
  )
})

void test("report rejects a classification whose owner no longer matches an active dependency path", () => {
  const policy = createPolicyDocument()
  policy.advisories[0].owner = "packages/db"
  const report = createDependencyAdvisoryReport({
    auditDocument: createAuditDocument(),
    auditSource: { kind: "test" },
    generatedAt: "2026-07-27T12:00:00.000Z",
    policyDocument: policy,
  })
  const postcss = report.advisories.find(({ id }) => id === "GHSA-qx2v-qp2m-jg93")

  assert.ok(postcss)
  assert.equal(postcss.policyStatus, "unclassified")
  assert.equal(postcss.classificationIssue, "owner-path-mismatch")
})

void test("report rejects a classification when any active dependency path has another owner", () => {
  const audit = createAuditDocument()
  audit.advisories[1].findings[0].paths.push("packages__ui>next>postcss")
  const report = createDependencyAdvisoryReport({
    auditDocument: audit,
    auditSource: { kind: "test" },
    generatedAt: "2026-07-27T12:00:00.000Z",
    policyDocument: createPolicyDocument(),
  })
  const postcss = report.advisories.find(({ id }) => id === "GHSA-qx2v-qp2m-jg93")

  assert.ok(postcss)
  assert.equal(postcss.policyStatus, "unclassified")
  assert.equal(postcss.classificationIssue, "owner-path-mismatch")
})

void test("repository maintainers classify an advisory shared across workspaces", () => {
  const audit = createAuditDocument()
  audit.advisories[1].findings[0].paths.push("packages__ui>next>postcss")
  const policy = createPolicyDocument()
  policy.advisories[0].owner = "repository-maintainers"
  const report = createDependencyAdvisoryReport({
    auditDocument: audit,
    auditSource: { kind: "test" },
    generatedAt: "2026-07-27T12:00:00.000Z",
    policyDocument: policy,
  })
  const postcss = report.advisories.find(({ id }) => id === "GHSA-qx2v-qp2m-jg93")

  assert.ok(postcss)
  assert.equal(postcss.policyStatus, "classified-current")
  assert.equal(postcss.classificationIssue, null)
})

void test("report rejects a classification whose fixed-version range drifted", () => {
  const policy = createPolicyDocument()
  policy.advisories[0].fixedVersion = ">=9.0.0"
  const report = createDependencyAdvisoryReport({
    auditDocument: createAuditDocument(),
    auditSource: { kind: "test" },
    generatedAt: "2026-07-27T12:00:00.000Z",
    policyDocument: policy,
  })
  const postcss = report.advisories.find(({ id }) => id === "GHSA-qx2v-qp2m-jg93")

  assert.ok(postcss)
  assert.equal(postcss.policyStatus, "unclassified")
  assert.equal(postcss.classificationIssue, "fixed-version-mismatch")
})

void test("policy evidence must resolve to readable repository files", () => {
  const fixtureDirectory = mkdtempSync(path.join(tmpdir(), "dependency-evidence-"))
  const policy = createPolicyDocument()
  policy.advisories = [policy.advisories[0]]
  const evidencePath = path.join(fixtureDirectory, "apps", "app", "package.json")

  try {
    mkdirSync(path.dirname(evidencePath), { recursive: true })
    writeFileSync(evidencePath, "{}\n")
    assert.doesNotThrow(() => validateDependencyAdvisoryEvidence(policy, fixtureDirectory))

    rmSync(evidencePath)
    assert.throws(
      () => validateDependencyAdvisoryEvidence(policy, fixtureDirectory),
      /Dependency advisory policy evidence is missing/
    )
  } finally {
    rmSync(fixtureDirectory, { force: true, recursive: true })
  }
})

void test("CLI reports active high advisories without turning findings into a failing gate", () => {
  const fixtureDirectory = mkdtempSync(path.join(tmpdir(), "dependency-advisories-"))
  const auditPath = path.join(fixtureDirectory, "audit.json")
  const policyPath = path.join(fixtureDirectory, "policy.json")

  try {
    writeFileSync(auditPath, JSON.stringify(createAuditDocument()))
    writeFileSync(policyPath, JSON.stringify(createPolicyDocument()))
    const result = spawnSync(
      process.execPath,
      [reportScript, "--", "--audit-json", auditPath, "--policy", policyPath],
      { encoding: "utf8" }
    )

    assert.equal(result.status, 0, result.stderr)
    const report = parseCliReport(result.stdout)
    assert.equal(report.summary.high, 1)
    assert.equal(report.summary.unclassifiedAdvisoryCount, 1)
    assert.equal(report.nonGating, true)
  } finally {
    rmSync(fixtureDirectory, { force: true, recursive: true })
  }
})
