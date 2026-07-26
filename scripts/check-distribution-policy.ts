import path from "node:path"

import { Effect } from "effect"

import { createDistributionPolicyReportEffect } from "../packages/harness/src/distribution-policy/index.js"

const root = path.resolve(import.meta.dirname, "..")

void Effect.runPromise(createDistributionPolicyReportEffect(root)).then(
  (report) => {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    if (!report.ok) {
      process.exitCode = 1
    }

    return undefined
  },
  (error: unknown) => {
    process.stderr.write(`${JSON.stringify(formatError(error), null, 2)}\n`)
    process.exitCode = 1

    return undefined
  }
)

function formatError(error: unknown): {
  readonly code: string
  readonly filePath: string | null
  readonly message: string
} {
  if (error !== null && typeof error === "object") {
    return {
      code: "code" in error ? String(error.code) : "DISTRIBUTION_POLICY_CHECK_FAILED",
      filePath: "filePath" in error && typeof error.filePath === "string" ? error.filePath : null,
      message:
        "message" in error
          ? String(error.message)
          : "Distribution policy check failed without a message.",
    }
  }

  return {
    code: "DISTRIBUTION_POLICY_CHECK_FAILED",
    filePath: null,
    message: String(error),
  }
}
