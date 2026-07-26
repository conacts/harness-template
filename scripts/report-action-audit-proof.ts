import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { Effect } from "effect"

import { actionManifest } from "../actions.manifest.js"
import { createActionAuditProofReportEffect } from "../packages/actions/src/audit-proof.js"

const root = fileURLToPath(new URL("..", import.meta.url))
const pretty = process.argv.includes("--pretty")

class ActionAuditProofSourceInventoryError extends Error {
  readonly _tag = "ActionAuditProofSourceInventoryError"

  constructor(input: { readonly cause: unknown; readonly message: string }) {
    super(input.message, {
      cause: input.cause,
    })
    this.name = this._tag
  }
}

const readAvailablePathsEffect = Effect.try({
  try: () =>
    execFileSync("git", ["ls-files"], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\n")
      .filter((filePath) => filePath.length > 0),
  catch: (cause) =>
    new ActionAuditProofSourceInventoryError({
      cause,
      message: "Failed to read tracked repository source with `git ls-files`.",
    }),
})

Effect.runPromise(
  Effect.flatMap(readAvailablePathsEffect, (availablePaths) =>
    createActionAuditProofReportEffect({
      actions: actionManifest,
      availablePaths,
    })
  )
).then(
  (report) => process.stdout.write(`${JSON.stringify(report, null, pretty ? 2 : undefined)}\n`),
  (error: unknown) => {
    process.stderr.write(`${JSON.stringify(formatError(error), null, 2)}\n`)
    process.exitCode = 1
  }
)

function formatError(error: unknown): {
  readonly actionId: string | null
  readonly auditAction: string | null
  readonly code: string
  readonly filePath: string | null
  readonly message: string
} {
  if (error !== null && typeof error === "object") {
    return {
      actionId: "actionId" in error ? String(error.actionId) : null,
      auditAction: "auditAction" in error ? String(error.auditAction) : null,
      code: "_tag" in error ? String(error._tag) : "ACTION_AUDIT_PROOF_REPORT_FAILED",
      filePath: "filePath" in error ? String(error.filePath) : null,
      message:
        "message" in error
          ? String(error.message)
          : "Action audit proof report failed without a message.",
    }
  }

  return {
    actionId: null,
    auditAction: null,
    code: "ACTION_AUDIT_PROOF_REPORT_FAILED",
    filePath: null,
    message: String(error),
  }
}
