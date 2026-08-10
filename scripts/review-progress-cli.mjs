import { readFileSync } from "node:fs"

import { getReviewProgressAction } from "./review-progress.mjs"
import { parseReviewProgressMarkers } from "./review-progress-marker.mjs"
import { assertReviewProgressComplete } from "./review-progress-validation.mjs"

const args = process.argv.slice(2)
const requireComplete = args.includes("--require-complete")
const positional = args.filter((argument) => argument !== "--require-complete")

if (positional.length > 1) {
  console.error(
    JSON.stringify({
      ok: false,
      error: "usage: review-progress:check [--require-complete] [comments-json-file|-]",
    })
  )
  process.exitCode = 1
} else {
  try {
    const inputPath = positional[0] ?? "-"
    /** @type {unknown} */
    const transcript = JSON.parse(readFileSync(inputPath === "-" ? 0 : inputPath, "utf8"))
    const manifests = parseReviewProgressMarkers(transcript)
    const latest = manifests.at(-1)

    if (latest === undefined) {
      throw new Error("no review-progress state was parsed")
    }
    if (requireComplete) {
      assertReviewProgressComplete(latest)
    }

    console.log(
      JSON.stringify({
        ok: true,
        manifestCount: manifests.length,
        repository: latest.repository,
        linearIssue: latest.linearIssue,
        pullRequest: latest.pullRequest,
        key: latest.key,
        pass: latest.pass,
        status: latest.status,
        inventoryHash: latest.inventoryHash,
        coverageHash: latest.coverageHash,
        remainingChunkCount: latest.remainingChunkIds.length,
        action: getReviewProgressAction(latest),
      })
    )
  } catch (error) {
    console.error(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    )
    process.exitCode = 1
  }
}
