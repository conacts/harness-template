import { readFileSync } from "node:fs"

import {
  advanceReviewProgress,
  createReviewProgressManifest,
  getReviewProgressAction,
} from "./review-progress.mjs"
import { loadAuthenticatedReviewProgressTranscript } from "./review-progress-github.mjs"
import {
  assertReviewProgressChain,
  parseReviewProgressMarkers,
  serializeReviewProgressMarkers,
} from "./review-progress-marker.mjs"
import { ReviewProgressValidationError, isPlainObject } from "./review-progress-shared.mjs"

/** @typedef {import("./review-progress-types.d.ts").ReviewProgressManifest} ReviewProgressManifest */
/** @typedef {import("./review-progress-types.d.ts").ReviewProgressAdvanceRequest} ReviewProgressAdvanceRequest */

/**
 * @param {unknown} value
 * @returns {asserts value is ReviewProgressAdvanceRequest}
 */
function assertAdvanceRequest(value) {
  if (
    !isPlainObject(value) ||
    !("parentManifestHash" in value) ||
    (value.parentManifestHash !== null && typeof value.parentManifestHash !== "string") ||
    !isPlainObject(value.snapshot) ||
    (value.pass !== undefined && !isPlainObject(value.pass))
  ) {
    throw new ReviewProgressValidationError([
      "advance request must include parentManifestHash and snapshot",
    ])
  }
  if ("transcript" in value) {
    throw new ReviewProgressValidationError([
      "advance request cannot include caller-supplied transcript metadata",
    ])
  }
}

const args = process.argv.slice(2)

if (args.length > 1) {
  console.error(
    JSON.stringify({
      ok: false,
      error: "usage: review-progress:advance [request-file|-]",
    })
  )
  process.exitCode = 1
} else {
  try {
    const inputPath = args[0] ?? "-"
    /** @type {unknown} */
    const parsed = JSON.parse(readFileSync(inputPath === "-" ? 0 : inputPath, "utf8"))
    assertAdvanceRequest(parsed)
    const request = parsed
    const transcript = loadAuthenticatedReviewProgressTranscript({
      repository: request.snapshot.repository,
      pullRequest: request.snapshot.pullRequest,
    })
    const manifests = parseReviewProgressMarkers(transcript, {
      allowEmpty: true,
      allowStaleReviewKey: true,
      allowStaleProviderState: true,
    })
    const authenticatedSnapshot = {
      ...request.snapshot,
      providerSnapshotHashes: transcript.providerSnapshotHashes,
    }
    /** @type {ReviewProgressManifest} */
    let candidate
    let alreadyPresent = false

    if (request.parentManifestHash === null) {
      if (request.pass !== undefined) {
        throw new ReviewProgressValidationError([
          "an initial review-progress request cannot include pass input",
        ])
      }
      candidate = createReviewProgressManifest(authenticatedSnapshot)
      const existing = manifests[0]
      if (existing !== undefined) {
        if (existing.manifestHash !== candidate.manifestHash) {
          throw new ReviewProgressValidationError([
            "initial review-progress request conflicts with the existing first manifest",
          ])
        }
        alreadyPresent = true
      }
    } else {
      if (typeof request.parentManifestHash !== "string" || !isPlainObject(request.pass)) {
        throw new ReviewProgressValidationError([
          "an advancing review-progress request requires a parent hash and pass input",
        ])
      }
      const parentIndex = manifests.findIndex(
        (manifest) => manifest.manifestHash === request.parentManifestHash
      )
      const parent = manifests[parentIndex]
      if (parent === undefined) {
        throw new ReviewProgressValidationError([
          `advance parent ${request.parentManifestHash} was not found in the trusted marker chain`,
        ])
      }
      candidate = advanceReviewProgress(parent, authenticatedSnapshot, request.pass)
      const existing = manifests[parentIndex + 1]
      if (existing !== undefined) {
        if (existing.manifestHash !== candidate.manifestHash) {
          throw new ReviewProgressValidationError([
            `advance parent ${request.parentManifestHash} already has a different child manifest`,
          ])
        }
        alreadyPresent = true
      } else if (parentIndex !== manifests.length - 1) {
        throw new ReviewProgressValidationError([
          `advance parent ${request.parentManifestHash} is not the latest manifest`,
        ])
      }
    }

    if (candidate.pullRequest !== transcript.pullRequest) {
      throw new ReviewProgressValidationError([
        `authenticated pull request ${String(transcript.pullRequest)} does not match candidate ${String(candidate.pullRequest)}`,
      ])
    }
    if (candidate.repository !== transcript.repository) {
      throw new ReviewProgressValidationError([
        `authenticated repository ${String(transcript.repository)} does not match candidate ${candidate.repository}`,
      ])
    }
    if (candidate.baseSha !== transcript.baseSha || candidate.headSha !== transcript.headSha) {
      throw new ReviewProgressValidationError([
        `advance candidate key ${candidate.key} does not match authenticated current base/head ${String(transcript.baseSha)}:${String(transcript.headSha)}`,
      ])
    }

    if (!alreadyPresent) {
      assertReviewProgressChain([...manifests, candidate])
    }

    const markers = serializeReviewProgressMarkers(candidate)
    console.log(
      JSON.stringify({
        ok: true,
        alreadyPresent,
        repository: candidate.repository,
        linearIssue: candidate.linearIssue,
        pullRequest: candidate.pullRequest,
        key: candidate.key,
        pass: candidate.pass,
        status: candidate.status,
        parentManifestHash: candidate.parentManifestHash,
        manifestHash: candidate.manifestHash,
        ...(markers.length === 1 ? { marker: markers[0] } : {}),
        markers,
        action: getReviewProgressAction(candidate),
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
