import { getReviewProgressAction } from "./review-progress.mjs"
import { loadAuthenticatedReviewProgressTranscript } from "./review-progress-github.mjs"
import { parseReviewProgressMarkers } from "./review-progress-marker.mjs"
import { repositoryPattern } from "./review-progress-shared.mjs"
import { assertReviewProgressComplete } from "./review-progress-validation.mjs"

const args = process.argv.slice(2)
const usage = "usage: review-progress:check [--require-complete] --repo owner/name --pr number"

try {
  let requireComplete = false
  /** @type {string | undefined} */
  let repository
  /** @type {number | undefined} */
  let pullRequest

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (argument === "--require-complete" && !requireComplete) {
      requireComplete = true
    } else if (argument === "--repo" && repository === undefined) {
      repository = args[index + 1]
      index += 1
    } else if (argument === "--pr" && pullRequest === undefined) {
      pullRequest = Number(args[index + 1])
      index += 1
    } else {
      throw new Error(usage)
    }
  }

  if (
    repository === undefined ||
    !repositoryPattern.test(repository) ||
    pullRequest === undefined ||
    !Number.isInteger(pullRequest) ||
    pullRequest <= 0
  ) {
    throw new Error(usage)
  }

  const transcript = loadAuthenticatedReviewProgressTranscript({ repository, pullRequest })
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
