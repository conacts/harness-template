import { fileURLToPath } from "node:url"

import {
  createRepositoryInvariantReportEffect,
  evaluateRepositoryInvariantPolicy,
  getRepositoryInvariantGateFailures,
  repositoryInvariantHardFailureCodes,
  type RepositoryInvariantFinding,
} from "../packages/harness/src/repository-invariants/index.js"
import { Effect } from "effect"

const root = fileURLToPath(new URL("..", import.meta.url))
const strict = process.argv.includes("--strict")

Effect.runPromise(createRepositoryInvariantReportEffect({ root })).then(
  (report) => {
    const evaluation = evaluateRepositoryInvariantPolicy(report.findings)
    const gateFailures = getRepositoryInvariantGateFailures(evaluation, {
      failOnAdvisories: strict,
    })

    if (!strict) {
      printFindings("Repository invariant advisory findings", evaluation.advisories)
    }

    if (gateFailures.length > 0) {
      printFindings(
        strict ? "Strict repository invariant check failed" : "Repository invariant check failed",
        gateFailures
      )
      process.exitCode = 1
      return undefined
    }

    process.stdout.write(
      strict
        ? `Strict repository invariant check passed. ${repositoryInvariantHardFailureCodes.length} selected drift codes enforced; no advisory findings.\n`
        : `Repository invariant check passed. ${repositoryInvariantHardFailureCodes.length} selected drift codes enforced; ${evaluation.advisories.length} advisory finding(s).\n`
    )

    return undefined
  },
  (error: unknown) => {
    process.stderr.write(`${JSON.stringify(formatError(error), null, 2)}\n`)
    process.exitCode = 1

    return undefined
  }
)

function printFindings(title: string, findings: readonly RepositoryInvariantFinding[]): void {
  if (findings.length === 0) {
    return
  }

  process.stderr.write(`${title}:\n`)

  for (const finding of findings) {
    const related =
      typeof finding.relatedWorkspace === "string" && finding.relatedWorkspace.length > 0
        ? ` -> ${finding.relatedWorkspace}`
        : ""
    process.stderr.write(`- [${finding.code}] ${finding.workspace}${related}: ${finding.message}\n`)
  }
}

function formatError(error: unknown): {
  readonly cause: string | null
  readonly code: string
  readonly message: string
} {
  if (error !== null && typeof error === "object") {
    return {
      cause: "cause" in error ? String(error.cause) : null,
      code: "code" in error ? String(error.code) : "REPOSITORY_INVARIANT_CHECK_FAILED",
      message:
        "message" in error
          ? String(error.message)
          : "Repository invariant check failed without a message.",
    }
  }

  return {
    cause: null,
    code: "REPOSITORY_INVARIANT_CHECK_FAILED",
    message: String(error),
  }
}
