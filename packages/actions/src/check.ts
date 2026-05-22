import { Effect } from "effect"

import { actionManifest } from "./manifest.js"
import { checkActionManifestEffect, formatActionManifestCheckReport } from "./checker.js"

async function main(): Promise<void> {
  const result = await Effect.runPromise(
    Effect.match(checkActionManifestEffect({ actions: actionManifest }), {
      onFailure: (error) => ({
        exitCode: 1,
        output: `Action manifest check failed.\n${formatActionManifestCheckError(error)}\n`,
        stream: "stderr" as const,
      }),
      onSuccess: (report) => ({
        exitCode: 0,
        output: formatActionManifestCheckReport(report),
        stream: "stdout" as const,
      }),
    })
  )

  if (result.stream === "stderr") {
    process.stderr.write(result.output)
  } else {
    process.stdout.write(result.output)
  }

  process.exitCode = result.exitCode
}

function formatActionManifestCheckError(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}

void main().catch((error) => {
  process.stderr.write(`${formatActionManifestCheckError(error)}\n`)
  process.exitCode = 1
})
