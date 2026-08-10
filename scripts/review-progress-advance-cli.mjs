import { readFileSync } from "node:fs"

import {
  advanceReviewProgress,
  createReviewProgressManifest,
  getReviewProgressAction,
} from "./review-progress.mjs"
import {
  assertReviewProgressChain,
  parseReviewProgressMarkers,
  serializeReviewProgressMarker,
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
    !isPlainObject(value.transcript) ||
    !isPlainObject(value.snapshot) ||
    (value.pass !== undefined && !isPlainObject(value.pass))
  ) {
    throw new ReviewProgressValidationError([
      "advance request must include parentManifestHash, transcript, and snapshot",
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
    const manifests = parseReviewProgressMarkers(request.transcript, {
      allowEmpty: true,
      allowStaleReviewKey: true,
    })
    /** @type {ReviewProgressManifest} */
    let candidate
    let alreadyPresent = false

    if (request.parentManifestHash === null) {
      if (request.pass !== undefined) {
        throw new ReviewProgressValidationError([
          "an initial review-progress request cannot include pass input",
        ])
      }
      candidate = createReviewProgressManifest(request.snapshot)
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
      candidate = advanceReviewProgress(parent, request.snapshot, request.pass)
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

    if (candidate.pullRequest !== request.transcript.pullRequest) {
      throw new ReviewProgressValidationError([
        `advance transcript pull request ${String(request.transcript.pullRequest)} does not match candidate ${String(candidate.pullRequest)}`,
      ])
    }
    if (candidate.repository !== request.transcript.repository) {
      throw new ReviewProgressValidationError([
        `advance transcript repository ${String(request.transcript.repository)} does not match candidate ${candidate.repository}`,
      ])
    }
    if (
      candidate.baseSha !== request.transcript.baseSha ||
      candidate.headSha !== request.transcript.headSha
    ) {
      throw new ReviewProgressValidationError([
        `advance candidate key ${candidate.key} does not match current transcript base/head ${String(request.transcript.baseSha)}:${String(request.transcript.headSha)}`,
      ])
    }

    if (!alreadyPresent) {
      assertReviewProgressChain([...manifests, candidate])
    }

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
        marker: serializeReviewProgressMarker(candidate),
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
