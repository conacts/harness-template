import { fileURLToPath } from "node:url"

import { createRepositoryInvariantReportEffect } from "../packages/harness/src/repository-invariants/index.js"
import { Effect } from "effect"

const root = fileURLToPath(new URL("..", import.meta.url))
const pretty = process.argv.includes("--pretty")

Effect.runPromise(createRepositoryInvariantReportEffect({ root })).then(
  (report) => process.stdout.write(`${JSON.stringify(report, null, pretty ? 2 : undefined)}\n`),
  (error: unknown) => {
    process.stderr.write(`${JSON.stringify(formatError(error), null, 2)}\n`)
    process.exitCode = 1
  }
)

function formatError(error: unknown): {
  readonly cause: string | null
  readonly code: string
  readonly message: string
} {
  if (error !== null && typeof error === "object") {
    return {
      cause: "cause" in error ? String(error.cause) : null,
      code: "code" in error ? String(error.code) : "REPOSITORY_INVARIANT_REPORT_FAILED",
      message:
        "message" in error
          ? String(error.message)
          : "Repository invariant report failed without a message.",
    }
  }

  return {
    cause: null,
    code: "REPOSITORY_INVARIANT_REPORT_FAILED",
    message: String(error),
  }
}
