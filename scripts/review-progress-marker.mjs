import {
  ReviewProgressValidationError,
  canonicalize,
  collectReviewProgressFailureResolutionFailures,
  collectReviewProgressCollectionTransitionFailures,
  hashReviewProgressValue,
  isPlainObject,
  repositoryPattern,
  sha1Pattern,
  sha256Pattern,
} from "./review-progress-shared.mjs"
import { TRUSTED_REVIEW_PROGRESS_AUTHORS } from "./review-progress-policy.mjs"
import { assertReviewProgressManifest } from "./review-progress-validation.mjs"

/** @typedef {import("./review-progress-types.d.ts").ReviewProgressChunk} ReviewProgressChunk */
/** @typedef {import("./review-progress-types.d.ts").ReviewProgressCommentTranscript} ReviewProgressCommentTranscript */
/** @typedef {import("./review-progress-types.d.ts").ReviewProgressManifest} ReviewProgressManifest */

export const REVIEW_PROGRESS_COMMENT_CHAR_LIMIT = 65_536
const REVIEW_PROGRESS_SEGMENT_BYTE_SIZE = 47_000

/**
 * @param {ReviewProgressManifest} previous
 * @param {ReviewProgressManifest} current
 */
function assertReconciliationLineage(previous, current) {
  const previousSources = new Map(previous.sources.map((source) => [source.id, source]))
  const currentSources = new Map(current.sources.map((source) => [source.id, source]))
  /** @type {Map<string, ReviewProgressChunk>} */
  const currentChunks = new Map()
  /** @type {string[]} */
  const reusedChunkIds = []
  /** @type {string[]} */
  const invalidatedChunkIds = []
  /** @type {string[]} */
  const removedSourceIds = []
  /** @type {string[]} */
  const invalidatedFindingIds = []

  for (const source of current.sources) {
    const previousSource = previousSources.get(source.id)
    for (const chunk of source.chunks) {
      currentChunks.set(chunk.id, chunk)
      const previousChunk = previousSource?.chunks.find((candidate) => candidate.id === chunk.id)
      const inheritsImmediateCoverage =
        previousSource?.contentHash === source.contentHash &&
        previousChunk?.coveredAtPass !== null &&
        previousChunk?.coveredAtPass !== undefined &&
        previousChunk.contentHash === chunk.contentHash &&
        previousChunk.coveredAtPass === chunk.coveredAtPass &&
        previousChunk.coveredContentHash === chunk.coveredContentHash
      if (
        chunk.coveredAtPass !== null &&
        !inheritsImmediateCoverage &&
        chunk.coveredAtPass !== current.pass
      ) {
        throw new ReviewProgressValidationError([
          `review-progress chunk ${chunk.id} restored coverage without immediate-predecessor or current-pass proof`,
        ])
      }
      if (!source.pendingReconciliation && inheritsImmediateCoverage) {
        reusedChunkIds.push(chunk.id)
      }
    }
  }

  for (const previousSource of previous.sources) {
    const currentSource = currentSources.get(previousSource.id)
    if (currentSource === undefined) {
      const currentCollection = current.collections.find(
        (collection) => collection.id === previousSource.collectionId
      )
      if (previousSource.collectionId !== null && currentCollection?.exhausted !== true) {
        throw new ReviewProgressValidationError([
          `review-progress source ${previousSource.id} was removed before collection ${previousSource.collectionId} was exhausted`,
        ])
      }
      removedSourceIds.push(previousSource.id)
    }
    for (const previousChunk of previousSource.chunks) {
      if (previousChunk.coveredAtPass === null) {
        continue
      }
      const currentChunk = currentSource?.chunks.find(
        (candidate) => candidate.id === previousChunk.id
      )
      if (
        currentSource?.contentHash !== previousSource.contentHash ||
        currentChunk === undefined ||
        currentChunk.contentHash !== previousChunk.contentHash
      ) {
        invalidatedChunkIds.push(previousChunk.id)
      }
    }
  }

  for (const previousFinding of previous.findings) {
    const currentChunk = currentChunks.get(previousFinding.chunkId)
    if (currentChunk?.contentHash !== previousFinding.contentHash) {
      invalidatedFindingIds.push(previousFinding.id)
    }
  }

  const expected = {
    reusedChunkIds,
    invalidatedChunkIds,
    removedSourceIds,
    invalidatedFindingIds,
  }
  const lineageFields = /** @type {const} */ ([
    "reusedChunkIds",
    "invalidatedChunkIds",
    "removedSourceIds",
    "invalidatedFindingIds",
  ])
  for (const lineageField of lineageFields) {
    expected[lineageField].sort((left, right) => left.localeCompare(right))
    if (
      hashReviewProgressValue(current.lineage[lineageField]) !==
      hashReviewProgressValue(expected[lineageField])
    ) {
      throw new ReviewProgressValidationError([
        `review-progress ${lineageField} does not match the prior manifest`,
      ])
    }
  }
}

/**
 * @param {ReviewProgressManifest} previous
 * @param {ReviewProgressManifest} current
 */
function assertOutcomeTransitions(previous, current) {
  const previousFindings = new Map(previous.findings.map((finding) => [finding.id, finding]))
  const currentFindings = new Map(current.findings.map((finding) => [finding.id, finding]))
  const invalidatedFindingIds = new Set(current.lineage.invalidatedFindingIds)

  for (const previousFinding of previous.findings) {
    const currentFinding = currentFindings.get(previousFinding.id)
    if (currentFinding === undefined) {
      if (!invalidatedFindingIds.has(previousFinding.id)) {
        throw new ReviewProgressValidationError([
          `review-progress finding ${previousFinding.id} was removed without invalidation lineage`,
        ])
      }
      continue
    }

    const previousIdentity = {
      sourceId: previousFinding.sourceId,
      chunkId: previousFinding.chunkId,
      contentHash: previousFinding.contentHash,
      summaryHash: previousFinding.summaryHash,
      foundAtPass: previousFinding.foundAtPass,
    }
    const currentIdentity = {
      sourceId: currentFinding.sourceId,
      chunkId: currentFinding.chunkId,
      contentHash: currentFinding.contentHash,
      summaryHash: currentFinding.summaryHash,
      foundAtPass: currentFinding.foundAtPass,
    }
    if (hashReviewProgressValue(currentIdentity) !== hashReviewProgressValue(previousIdentity)) {
      throw new ReviewProgressValidationError([
        `review-progress finding ${previousFinding.id} changed its immutable identity`,
      ])
    }
    if (previousFinding.status === "resolved") {
      if (
        currentFinding.status !== "resolved" ||
        currentFinding.resolvedAtPass !== previousFinding.resolvedAtPass
      ) {
        throw new ReviewProgressValidationError([
          `review-progress finding ${previousFinding.id} cannot reopen or change its resolution pass`,
        ])
      }
    } else if (
      currentFinding.status === "resolved" &&
      currentFinding.resolvedAtPass !== current.pass
    ) {
      throw new ReviewProgressValidationError([
        `review-progress finding ${previousFinding.id} must resolve in the current pass`,
      ])
    }
  }

  for (const currentFinding of current.findings) {
    if (
      !previousFindings.has(currentFinding.id) &&
      (currentFinding.foundAtPass !== current.pass ||
        currentFinding.status !== "open" ||
        currentFinding.resolvedAtPass !== undefined)
    ) {
      throw new ReviewProgressValidationError([
        `review-progress finding ${currentFinding.id} must be discovered open in the current pass`,
      ])
    }
  }

  const previousFailures = new Map(previous.failures.map((failure) => [failure.id, failure]))
  const currentFailures = new Map(current.failures.map((failure) => [failure.id, failure]))

  for (const previousFailure of previous.failures) {
    const currentFailure = currentFailures.get(previousFailure.id)
    if (currentFailure === undefined) {
      throw new ReviewProgressValidationError([
        `review-progress failure ${previousFailure.id} was removed from the marker chain`,
      ])
    }

    const previousIdentity = {
      sourceId: previousFailure.sourceId,
      code: previousFailure.code,
      evidenceHash: previousFailure.evidenceHash,
      detectedAtPass: previousFailure.detectedAtPass,
    }
    const currentIdentity = {
      sourceId: currentFailure.sourceId,
      code: currentFailure.code,
      evidenceHash: currentFailure.evidenceHash,
      detectedAtPass: currentFailure.detectedAtPass,
    }
    if (hashReviewProgressValue(currentIdentity) !== hashReviewProgressValue(previousIdentity)) {
      throw new ReviewProgressValidationError([
        `review-progress failure ${previousFailure.id} changed its immutable identity`,
      ])
    }
    if (previousFailure.status === "resolved") {
      if (
        currentFailure.status !== "resolved" ||
        currentFailure.resolvedAtPass !== previousFailure.resolvedAtPass
      ) {
        throw new ReviewProgressValidationError([
          `review-progress failure ${previousFailure.id} cannot reopen or change its resolution pass`,
        ])
      }
    } else if (
      currentFailure.status === "resolved" &&
      currentFailure.resolvedAtPass !== current.pass
    ) {
      throw new ReviewProgressValidationError([
        `review-progress failure ${previousFailure.id} must resolve in the current pass`,
      ])
    }
  }

  for (const currentFailure of current.failures) {
    if (
      !previousFailures.has(currentFailure.id) &&
      (currentFailure.detectedAtPass !== current.pass ||
        currentFailure.status !== "open" ||
        currentFailure.resolvedAtPass !== undefined)
    ) {
      throw new ReviewProgressValidationError([
        `review-progress failure ${currentFailure.id} must be detected open in the current pass`,
      ])
    }
  }
}

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {string[]}
 */
export function serializeReviewProgressMarkers(manifest) {
  assertReviewProgressManifest(manifest)
  const payload = JSON.stringify(canonicalize(manifest)).replaceAll("--", "\\u002d\\u002d")
  const marker = `<!-- codex-review-progress\n${payload}\n-->`
  if (marker.length <= REVIEW_PROGRESS_COMMENT_CHAR_LIMIT) {
    return [marker]
  }

  const payloadBytes = Buffer.from(payload, "utf8")
  const total = Math.ceil(payloadBytes.length / REVIEW_PROGRESS_SEGMENT_BYTE_SIZE)
  const markers = []
  for (let index = 0; index < total; index += 1) {
    const encodedPayload = payloadBytes
      .subarray(
        index * REVIEW_PROGRESS_SEGMENT_BYTE_SIZE,
        Math.min((index + 1) * REVIEW_PROGRESS_SEGMENT_BYTE_SIZE, payloadBytes.length)
      )
      .toString("base64url")
    const envelope = JSON.stringify({
      schemaVersion: 1,
      manifestHash: manifest.manifestHash,
      part: index + 1,
      total,
      encoding: "base64url",
      payload: encodedPayload,
    })
    const segmentedMarker = `<!-- codex-review-progress-part\n${envelope}\n-->`
    if (segmentedMarker.length > REVIEW_PROGRESS_COMMENT_CHAR_LIMIT) {
      throw new ReviewProgressValidationError([
        `review-progress marker segment ${String(index + 1)} exceeds GitHub's comment limit`,
      ])
    }
    markers.push(segmentedMarker)
  }
  return markers
}

/** @param {ReviewProgressManifest} manifest */
export function serializeReviewProgressMarker(manifest) {
  const markers = serializeReviewProgressMarkers(manifest)
  if (markers.length !== 1) {
    throw new ReviewProgressValidationError([
      "review-progress manifest requires multiple marker comments; use serializeReviewProgressMarkers",
    ])
  }
  return markers[0]
}

/** @param {readonly ReviewProgressManifest[]} manifests */
export function assertReviewProgressChain(manifests) {
  /** @type {Set<string>} */
  const seenHashes = new Set()
  /** @type {ReviewProgressManifest | null} */
  let previous = null

  for (const manifest of manifests) {
    assertReviewProgressManifest(manifest)
    if (seenHashes.has(manifest.manifestHash)) {
      throw new ReviewProgressValidationError([
        `duplicate review-progress manifest ${String(manifest.manifestHash)}`,
      ])
    }
    seenHashes.add(manifest.manifestHash)

    if (previous === null) {
      if (manifest.pass !== 0 || manifest.parentManifestHash !== null) {
        throw new ReviewProgressValidationError([
          "the first review-progress manifest must be pass 0 with no parent",
        ])
      }
    } else {
      if (manifest.pass !== previous.pass + 1) {
        throw new ReviewProgressValidationError(["review-progress pass numbers must be contiguous"])
      }
      if (manifest.parentManifestHash !== previous.manifestHash) {
        throw new ReviewProgressValidationError([
          "review-progress parent hash does not match the previous manifest",
        ])
      }
      if (
        hashReviewProgressValue(manifest.passes.slice(0, -1)) !==
        hashReviewProgressValue(previous.passes)
      ) {
        throw new ReviewProgressValidationError([
          "review-progress pass ledger does not preserve the previous manifest",
        ])
      }
      if (
        manifest.repository !== previous.repository ||
        manifest.linearIssue !== previous.linearIssue ||
        manifest.pullRequest !== previous.pullRequest
      ) {
        throw new ReviewProgressValidationError([
          "review-progress chain changed its repository, Linear issue, or pull request",
        ])
      }
      for (const kind of previous.requiredSourceKinds) {
        if (!manifest.requiredSourceKinds.includes(kind)) {
          throw new ReviewProgressValidationError([
            `review-progress chain removed required source kind ${kind}`,
          ])
        }
      }
      for (const kind of previous.requiredCollectionKinds) {
        if (!manifest.requiredCollectionKinds.includes(kind)) {
          throw new ReviewProgressValidationError([
            `review-progress chain removed required collection kind ${kind}`,
          ])
        }
      }
      const latestPass = manifest.passes.at(-1)
      const transitionFailures = collectReviewProgressCollectionTransitionFailures(
        previous,
        manifest,
        latestPass?.collectionPages,
        latestPass?.collectionCursorTransitions
      )
      if (transitionFailures.length > 0) {
        throw new ReviewProgressValidationError(transitionFailures)
      }
      assertReconciliationLineage(previous, manifest)
      assertOutcomeTransitions(previous, manifest)
      const failureResolutionFailures = collectReviewProgressFailureResolutionFailures(
        previous,
        manifest
      )
      if (failureResolutionFailures.length > 0) {
        throw new ReviewProgressValidationError(failureResolutionFailures)
      }
    }
    previous = manifest
  }

  return manifests
}

/**
 * @param {unknown} value
 * @returns {asserts value is ReviewProgressCommentTranscript}
 */
function assertReviewProgressCommentTranscript(value) {
  if (
    !isPlainObject(value) ||
    typeof value.repository !== "string" ||
    !repositoryPattern.test(value.repository) ||
    !Number.isInteger(value.pullRequest) ||
    value.pullRequest <= 0 ||
    typeof value.baseSha !== "string" ||
    !sha1Pattern.test(value.baseSha) ||
    typeof value.headSha !== "string" ||
    !sha1Pattern.test(value.headSha) ||
    !isPlainObject(value.pullRequestAuthor) ||
    typeof value.pullRequestAuthor.login !== "string" ||
    value.pullRequestAuthor.login.length === 0 ||
    !isPlainObject(value.providerSnapshotHashes) ||
    !Array.isArray(value.comments)
  ) {
    throw new ReviewProgressValidationError([
      "review-progress input must be a structured GitHub comment transcript",
    ])
  }

  for (const [kind, snapshotHash] of Object.entries(value.providerSnapshotHashes)) {
    if (
      kind.length === 0 ||
      typeof snapshotHash !== "string" ||
      !sha256Pattern.test(snapshotHash)
    ) {
      throw new ReviewProgressValidationError([
        "review-progress provider snapshot hashes must be named SHA-256 values",
      ])
    }
  }

  const commentIds = new Set()
  for (const comment of value.comments) {
    if (
      !isPlainObject(comment) ||
      (typeof comment.id !== "string" && !Number.isInteger(comment.id)) ||
      !isPlainObject(comment.author) ||
      typeof comment.author.login !== "string" ||
      comment.author.login.length === 0 ||
      typeof comment.body !== "string"
    ) {
      throw new ReviewProgressValidationError([
        "review-progress comments must include id, author.login, and body",
      ])
    }
    const commentId = String(comment.id)
    if (commentIds.has(commentId)) {
      throw new ReviewProgressValidationError([
        `review-progress transcript contains duplicate comment id ${commentId}`,
      ])
    }
    commentIds.add(commentId)
  }
}

/**
 * @param {unknown} transcriptInput
 * @param {{ allowEmpty?: boolean, allowStaleReviewKey?: boolean, allowStaleProviderState?: boolean }} [options]
 */
export function parseReviewProgressMarkers(transcriptInput, options = {}) {
  assertReviewProgressCommentTranscript(transcriptInput)
  const transcript = transcriptInput
  const trustedAuthors = new Set(
    TRUSTED_REVIEW_PROGRESS_AUTHORS.map((login) => login.toLocaleLowerCase("en-US"))
  )
  const pullRequestAuthor = transcript.pullRequestAuthor.login.toLocaleLowerCase("en-US")
  /** @type {ReviewProgressManifest[]} */
  const manifests = []
  const markerPattern = /<!--\s*codex-review-progress\s*\n(?<payload>[\s\S]*?)\n-->/gu
  const partPattern = /<!--\s*codex-review-progress-part\s*\n(?<payload>[\s\S]*?)\n-->/gu
  /** @type {{ author: string, manifestHash: string, total: number, parts: Buffer[] } | null} */
  let pendingSegments = null

  /** @param {string} payload */
  const parseManifestPayload = (payload) => {
    /** @type {unknown} */
    let parsed
    try {
      parsed = JSON.parse(payload)
    } catch (error) {
      throw new ReviewProgressValidationError([
        `review-progress marker contains invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      ])
    }
    if (!isPlainObject(parsed)) {
      throw new ReviewProgressValidationError([
        "review-progress marker payload must be a JSON object",
      ])
    }
    return assertReviewProgressManifest(parsed)
  }

  for (const comment of transcript.comments) {
    const openingCount = [...comment.body.matchAll(/<!--\s*codex-review-progress(?:-part)?\b/gu)]
      .length
    if (openingCount === 0) {
      continue
    }
    const author = comment.author.login.toLocaleLowerCase("en-US")
    if (!trustedAuthors.has(author) || author === pullRequestAuthor) {
      throw new ReviewProgressValidationError([
        `review-progress comment ${String(comment.id)} author ${comment.author.login} is not a trusted independent reviewer`,
      ])
    }
    const matches = [...comment.body.matchAll(markerPattern)]
    const partMatches = [...comment.body.matchAll(partPattern)]
    if (openingCount !== matches.length + partMatches.length) {
      throw new ReviewProgressValidationError([
        `review-progress marker in comment ${String(comment.id)} is truncated or missing its closing delimiter`,
      ])
    }
    if (matches.length + partMatches.length !== 1) {
      throw new ReviewProgressValidationError([
        `review-progress comment ${String(comment.id)} must contain exactly one marker`,
      ])
    }

    const payload = matches[0]?.groups?.payload
    if (payload !== undefined) {
      if (pendingSegments !== null) {
        throw new ReviewProgressValidationError([
          "review-progress marker segments must be contiguous and complete",
        ])
      }
      manifests.push(parseManifestPayload(payload))
      continue
    }

    const partPayload = partMatches[0]?.groups?.payload
    /** @type {unknown} */
    let envelope
    try {
      envelope = partPayload === undefined ? undefined : JSON.parse(partPayload)
    } catch (error) {
      throw new ReviewProgressValidationError([
        `review-progress marker part contains invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      ])
    }
    if (
      !isPlainObject(envelope) ||
      envelope.schemaVersion !== 1 ||
      typeof envelope.manifestHash !== "string" ||
      !Number.isInteger(envelope.part) ||
      envelope.part < 1 ||
      !Number.isInteger(envelope.total) ||
      envelope.total < 2 ||
      envelope.part > envelope.total ||
      envelope.encoding !== "base64url" ||
      typeof envelope.payload !== "string" ||
      !/^[A-Za-z0-9_-]+$/u.test(envelope.payload)
    ) {
      throw new ReviewProgressValidationError(["review-progress marker part is malformed"])
    }
    if (pendingSegments === null) {
      if (envelope.part !== 1) {
        throw new ReviewProgressValidationError([
          "review-progress segmented marker must start with part 1",
        ])
      }
      pendingSegments = {
        author,
        manifestHash: envelope.manifestHash,
        total: envelope.total,
        parts: [],
      }
    }
    if (
      pendingSegments.author !== author ||
      pendingSegments.manifestHash !== envelope.manifestHash ||
      pendingSegments.total !== envelope.total ||
      envelope.part !== pendingSegments.parts.length + 1
    ) {
      throw new ReviewProgressValidationError([
        "review-progress marker segments changed identity, author, count, or order",
      ])
    }
    pendingSegments.parts.push(Buffer.from(envelope.payload, "base64url"))
    if (envelope.part === envelope.total) {
      const manifest = parseManifestPayload(Buffer.concat(pendingSegments.parts).toString("utf8"))
      if (manifest.manifestHash !== pendingSegments.manifestHash) {
        throw new ReviewProgressValidationError([
          "review-progress marker segments do not match their manifest hash",
        ])
      }
      manifests.push(manifest)
      pendingSegments = null
    }
  }
  if (pendingSegments !== null) {
    throw new ReviewProgressValidationError([
      `review-progress segmented marker ${pendingSegments.manifestHash} is truncated`,
    ])
  }
  if (manifests.length === 0 && options.allowEmpty !== true) {
    throw new ReviewProgressValidationError(["no codex-review-progress marker was found"])
  }

  if (manifests.length > 0) {
    assertReviewProgressChain(manifests)
    if (manifests[0].repository !== transcript.repository) {
      throw new ReviewProgressValidationError([
        `review-progress transcript repository ${transcript.repository} does not match marker ${manifests[0].repository}`,
      ])
    }
    if (manifests[0].pullRequest !== transcript.pullRequest) {
      throw new ReviewProgressValidationError([
        `review-progress transcript pull request ${String(transcript.pullRequest)} does not match marker ${String(manifests[0].pullRequest)}`,
      ])
    }
    const latest = manifests.at(-1)
    if (
      options.allowStaleReviewKey !== true &&
      (latest?.baseSha !== transcript.baseSha || latest.headSha !== transcript.headSha)
    ) {
      throw new ReviewProgressValidationError([
        `review-progress latest key ${String(latest?.key)} does not match current base/head ${transcript.baseSha}:${transcript.headSha}`,
      ])
    }
    if (
      options.allowStaleProviderState !== true &&
      hashReviewProgressValue(latest?.providerSnapshotHashes) !==
        hashReviewProgressValue(transcript.providerSnapshotHashes)
    ) {
      throw new ReviewProgressValidationError([
        "review-progress latest provider snapshots do not match current GitHub collections",
      ])
    }
  }
  return manifests
}
