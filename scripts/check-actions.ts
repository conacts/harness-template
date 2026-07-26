import { actionManifest } from "../actions.manifest.js"
import {
  checkActionManifest,
  formatActionManifestCheckReport,
} from "../packages/actions/src/checker.js"
import { createRepositoryActionCoverageCatalog } from "./actions/coverage-catalog.js"

async function main(): Promise<void> {
  try {
    const report = await checkActionManifest({
      actions: actionManifest,
      coverageCatalog: createRepositoryActionCoverageCatalog(),
    })

    process.stdout.write(formatActionManifestCheckReport(report))
    process.exitCode = 0
  } catch (error) {
    process.stderr.write(
      `Action manifest check failed.\n${formatActionManifestCheckError(error)}\n`
    )
    process.exitCode = 1
  }
}

function formatActionManifestCheckError(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}

void main().catch((error: unknown) => {
  process.stderr.write(`${formatActionManifestCheckError(error)}\n`)
  process.exitCode = 1
})
