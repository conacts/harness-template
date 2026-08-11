import { assertReviewProgressManifest } from "./review-progress-validation.mjs"
import {
  AUTHENTICATED_GITHUB_COLLECTION_KINDS,
  REQUIRED_REVIEW_COLLECTION_KINDS,
  REQUIRED_REVIEW_SOURCE_KINDS,
  REVIEW_PASS_TOTAL_TOKEN_BUDGET,
  REVIEW_PROGRESS_SCHEMA_VERSION,
  ReviewProgressValidationError,
  allowedFailureCodes,
  calculateInventoryHash,
  calculateStatus,
  clone,
  collectCoverage,
  collectReviewProgressFailureResolutionFailures,
  collectReviewProgressCollectionTransitionFailures,
  hashReviewProgressManifest,
  hashReviewProgressValue,
  normalizeSnapshotCollection,
  normalizeSnapshotSource,
  normalizeStringArray,
} from "./review-progress-shared.mjs"

/**
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressAction} ReviewProgressAction
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressCoveredChunk} ReviewProgressCoveredChunk
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressFinding} ReviewProgressFinding
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressManifest} ReviewProgressManifest
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressPassInput} ReviewProgressPassInput
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSnapshot} ReviewProgressSnapshot
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSource} ReviewProgressSource
 */

export {
  REQUIRED_REVIEW_COLLECTION_KINDS,
  REQUIRED_REVIEW_SOURCE_KINDS,
  REVIEW_COLLECTION_PAGE_SIZE,
  REVIEW_COLLECTION_PASS_PAGE_BUDGET,
  REVIEW_PASS_ITEM_TOKEN_BUDGET,
  REVIEW_PASS_TOTAL_TOKEN_BUDGET,
  REVIEW_PROGRESS_SCHEMA_VERSION,
  ReviewProgressValidationError,
  calculateReviewProgressChunkTokenCount,
  collectReviewProgressIncompleteReasons,
  hashReviewProgressManifest,
  hashReviewProgressValue,
} from "./review-progress-shared.mjs"

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {ReviewProgressManifest}
 */
function sealManifest(manifest) {
  const sealed = clone(manifest)
  sealed.sources.sort((left, right) => left.id.localeCompare(right.id))
  sealed.collections.sort((left, right) => left.id.localeCompare(right.id))
  sealed.findings.sort((left, right) => left.id.localeCompare(right.id))
  sealed.failures.sort((left, right) => left.id.localeCompare(right.id))
  const coverage = collectCoverage(sealed)
  sealed.completedChunks = coverage.completedChunks
  sealed.completedSourceIds = coverage.completedSourceIds
  sealed.remainingChunkIds = coverage.remainingChunkIds
  sealed.inventoryHash = calculateInventoryHash(sealed)
  sealed.coverageHash = hashReviewProgressValue(coverage.completedChunks)
  sealed.status = calculateStatus(sealed)
  sealed.manifestHash = hashReviewProgressManifest(sealed)
  return sealed
}

/**
 * @param {ReviewProgressSnapshot} snapshot
 * @returns {Record<string, string>}
 */
function providerSnapshotHashesFromSnapshot(snapshot) {
  /** @type {Record<string, string>} */
  const hashes = {}
  const provided = snapshot.providerSnapshotHashes
  if (provided !== undefined) {
    for (const kind of Object.keys(provided).sort((left, right) => left.localeCompare(right))) {
      hashes[kind] = provided[kind]
    }
    return hashes
  }
  for (const collection of snapshot.collections) {
    if (AUTHENTICATED_GITHUB_COLLECTION_KINDS.includes(collection.kind)) {
      hashes[collection.kind] = collection.snapshotHash
    }
  }
  return hashes
}

/**
 * @param {ReviewProgressSnapshot} snapshot
 * @returns {ReviewProgressManifest}
 */
export function createReviewProgressManifest(snapshot) {
  /** @type {ReviewProgressManifest} */
  const manifest = sealManifest({
    schemaVersion: REVIEW_PROGRESS_SCHEMA_VERSION,
    repository: snapshot.repository,
    linearIssue: snapshot.linearIssue,
    pullRequest: snapshot.pullRequest,
    baseSha: snapshot.baseSha,
    headSha: snapshot.headSha,
    key: `${String(snapshot.baseSha)}:${String(snapshot.headSha)}`,
    pass: 0,
    recordedAt: snapshot.recordedAt,
    parentManifestHash: null,
    requiredSourceKinds:
      snapshot.requiredSourceKinds === undefined
        ? [...REQUIRED_REVIEW_SOURCE_KINDS]
        : normalizeStringArray(snapshot.requiredSourceKinds),
    requiredCollectionKinds:
      snapshot.requiredCollectionKinds === undefined
        ? [...REQUIRED_REVIEW_COLLECTION_KINDS]
        : normalizeStringArray(snapshot.requiredCollectionKinds),
    providerSnapshotHashes: providerSnapshotHashesFromSnapshot(snapshot),
    sources: snapshot.sources.map(normalizeSnapshotSource),
    collections: snapshot.collections.map(normalizeSnapshotCollection),
    collectionScanHistory: normalizeStringArray(
      snapshot.collections.map((collection) => collection.scanId)
    ),
    passes: [],
    findings: [],
    failures: [],
    lineage: {
      reusedChunkIds: [],
      invalidatedChunkIds: [],
      removedSourceIds: [],
      invalidatedFindingIds: [],
    },
    completedChunks: [],
    completedSourceIds: [],
    remainingChunkIds: [],
    inventoryHash: "",
    coverageHash: "",
    status: "in_progress",
    manifestHash: "",
  })

  assertReviewProgressManifest(manifest)
  return manifest
}

/**
 * @param {ReviewProgressSource} previousSource
 * @param {ReviewProgressSource} nextSource
 * @returns {{ reusedChunkIds: string[], invalidatedChunkIds: string[] }}
 */
function reuseMatchingCoverage(previousSource, nextSource) {
  const previousChunks = new Map(previousSource.chunks.map((chunk) => [chunk.id, chunk]))
  const sourceContentMatches = previousSource.contentHash === nextSource.contentHash
  /** @type {string[]} */
  const reusedChunkIds = []
  /** @type {string[]} */
  const invalidatedChunkIds = []

  for (const chunk of nextSource.chunks) {
    const previousChunk = previousChunks.get(chunk.id)
    if (sourceContentMatches && previousChunk?.contentHash === chunk.contentHash) {
      chunk.coveredAtPass = previousChunk.coveredAtPass
      chunk.coveredContentHash = previousChunk.coveredContentHash
      if (Number.isInteger(chunk.coveredAtPass)) {
        reusedChunkIds.push(chunk.id)
      }
    } else if (previousChunk !== undefined && Number.isInteger(previousChunk.coveredAtPass)) {
      invalidatedChunkIds.push(chunk.id)
    }
  }

  for (const previousChunk of previousChunks.values()) {
    if (
      Number.isInteger(previousChunk.coveredAtPass) &&
      !nextSource.chunks.some((chunk) => chunk.id === previousChunk.id)
    ) {
      invalidatedChunkIds.push(previousChunk.id)
    }
  }

  return { reusedChunkIds, invalidatedChunkIds }
}

/**
 * @param {ReviewProgressManifest} manifest
 * @param {ReviewProgressSnapshot} snapshot
 * @returns {ReviewProgressManifest}
 */
function reconcileManifest(manifest, snapshot) {
  if (snapshot.repository !== manifest.repository) {
    throw new ReviewProgressValidationError([
      `snapshot repository ${String(snapshot.repository)} does not match manifest ${manifest.repository}`,
    ])
  }
  if (snapshot.linearIssue !== manifest.linearIssue) {
    throw new ReviewProgressValidationError([
      `snapshot Linear issue ${String(snapshot.linearIssue)} does not match manifest ${manifest.linearIssue}`,
    ])
  }
  if (snapshot.pullRequest !== manifest.pullRequest) {
    throw new ReviewProgressValidationError([
      `snapshot pull request ${String(snapshot.pullRequest)} does not match manifest ${String(manifest.pullRequest)}`,
    ])
  }

  const next = clone(manifest)
  const previousSources = new Map(next.sources.map((source) => [source.id, source]))
  const previousCollections = new Map(
    next.collections.map((collection) => [collection.id, collection])
  )
  const previousFindings = next.findings
  const incomingSources = snapshot.sources.map(normalizeSnapshotSource)
  const incomingCollections = snapshot.collections.map(normalizeSnapshotCollection)
  const previousCollectionsByKind = new Map(
    next.collections.map((collection) => [collection.kind, collection])
  )
  for (const incomingCollection of incomingCollections) {
    const previousCollection = previousCollectionsByKind.get(incomingCollection.kind)
    if (previousCollection !== undefined && previousCollection.id !== incomingCollection.id) {
      throw new ReviewProgressValidationError([
        `collection kind ${incomingCollection.kind} changed stable id from ${previousCollection.id} to ${incomingCollection.id}`,
      ])
    }
  }
  const collectionScanHistory = new Set(next.collectionScanHistory)
  for (const incomingCollection of incomingCollections) {
    const previousCollection = previousCollections.get(incomingCollection.id)
    if (incomingCollection.scanId === previousCollection?.scanId) {
      continue
    }
    if (collectionScanHistory.has(incomingCollection.scanId)) {
      throw new ReviewProgressValidationError([
        `collection ${incomingCollection.id} reuses historical scanId ${incomingCollection.scanId}`,
      ])
    }
    collectionScanHistory.add(incomingCollection.scanId)
  }
  const incomingSourceIds = new Set(incomingSources.map((source) => source.id))
  const incomingCollectionMap = new Map(
    incomingCollections.map((collection) => [collection.id, collection])
  )
  for (const previousCollection of previousCollections.values()) {
    if (!previousCollection.exhausted && !incomingCollectionMap.has(previousCollection.id)) {
      throw new ReviewProgressValidationError([
        `snapshot omitted open collection ${previousCollection.id}`,
      ])
    }
  }
  /** @type {ReviewProgressSource[]} */
  const reconciledSources = []
  /** @type {string[]} */
  const reusedChunkIds = []
  /** @type {string[]} */
  const invalidatedChunkIds = []
  /** @type {string[]} */
  const removedSourceIds = []

  for (const incoming of incomingSources) {
    const previous = previousSources.get(incoming.id)
    if (previous !== undefined) {
      const reuse = reuseMatchingCoverage(previous, incoming)
      reusedChunkIds.push(...reuse.reusedChunkIds)
      invalidatedChunkIds.push(...reuse.invalidatedChunkIds)
    }
    reconciledSources.push(incoming)
  }

  for (const previous of previousSources.values()) {
    if (incomingSourceIds.has(previous.id)) {
      continue
    }

    const collection =
      typeof previous.collectionId === "string"
        ? incomingCollectionMap.get(previous.collectionId)
        : undefined
    if (collection !== undefined && !collection.exhausted) {
      const pendingSource = clone(previous)
      pendingSource.pendingReconciliation = true
      reconciledSources.push(pendingSource)
      continue
    }

    removedSourceIds.push(previous.id)
    for (const chunk of previous.chunks) {
      if (Number.isInteger(chunk.coveredAtPass)) {
        invalidatedChunkIds.push(chunk.id)
      }
    }
  }

  /** @type {Map<string, import("./review-progress-types.d.ts").ReviewProgressChunk>} */
  const nextChunks = new Map()
  for (const source of reconciledSources) {
    for (const chunk of source.chunks) {
      nextChunks.set(chunk.id, chunk)
    }
  }

  /** @type {ReviewProgressFinding[]} */
  const retainedFindings = []
  /** @type {string[]} */
  const invalidatedFindingIds = []
  for (const finding of previousFindings) {
    const chunk = nextChunks.get(finding.chunkId)
    if (chunk?.contentHash === finding.contentHash) {
      retainedFindings.push(finding)
    } else {
      invalidatedFindingIds.push(finding.id)
    }
  }

  next.baseSha = snapshot.baseSha
  next.headSha = snapshot.headSha
  next.key = `${String(snapshot.baseSha)}:${String(snapshot.headSha)}`
  next.recordedAt = snapshot.recordedAt
  const requiredSourceKinds =
    snapshot.requiredSourceKinds === undefined
      ? next.requiredSourceKinds
      : normalizeStringArray(snapshot.requiredSourceKinds)
  const requiredCollectionKinds =
    snapshot.requiredCollectionKinds === undefined
      ? next.requiredCollectionKinds
      : normalizeStringArray(snapshot.requiredCollectionKinds)
  const removedRequiredSourceKinds = next.requiredSourceKinds.filter(
    (kind) => !requiredSourceKinds.includes(kind)
  )
  const removedRequiredCollectionKinds = next.requiredCollectionKinds.filter(
    (kind) => !requiredCollectionKinds.includes(kind)
  )
  if (removedRequiredSourceKinds.length > 0 || removedRequiredCollectionKinds.length > 0) {
    throw new ReviewProgressValidationError([
      ...removedRequiredSourceKinds.map(
        (kind) => `snapshot cannot remove required source kind ${kind}`
      ),
      ...removedRequiredCollectionKinds.map(
        (kind) => `snapshot cannot remove required collection kind ${kind}`
      ),
    ])
  }
  next.requiredSourceKinds = requiredSourceKinds
  next.requiredCollectionKinds = requiredCollectionKinds
  next.providerSnapshotHashes = providerSnapshotHashesFromSnapshot(snapshot)
  next.sources = reconciledSources
  next.collections = incomingCollections
  next.collectionScanHistory = normalizeStringArray([...collectionScanHistory])
  next.findings = retainedFindings
  next.lineage = {
    reusedChunkIds: normalizeStringArray(reusedChunkIds),
    invalidatedChunkIds: normalizeStringArray(invalidatedChunkIds),
    removedSourceIds: normalizeStringArray(removedSourceIds),
    invalidatedFindingIds: normalizeStringArray(invalidatedFindingIds),
  }

  return next
}

/**
 * @param {ReviewProgressManifest} manifest
 * @param {ReviewProgressSnapshot} snapshot
 * @param {ReviewProgressPassInput} reviewPass
 * @returns {ReviewProgressManifest}
 */
export function advanceReviewProgress(manifest, snapshot, reviewPass) {
  assertReviewProgressManifest(manifest)
  const next = reconcileManifest(manifest, snapshot)
  const nextPass = Number(manifest.pass) + 1
  /** @type {Map<string, { chunk: import("./review-progress-types.d.ts").ReviewProgressChunk, source: ReviewProgressSource }>} */
  const chunkMap = new Map()

  for (const source of next.sources) {
    for (const chunk of source.chunks) {
      chunkMap.set(chunk.id, { chunk, source })
    }
  }

  const requestedChunkIds = reviewPass.coveredChunkIds ?? []
  const resolvedFailureIds = new Set(reviewPass.resolvedFailureIds ?? [])
  if (new Set(requestedChunkIds).size !== requestedChunkIds.length) {
    throw new ReviewProgressValidationError(["one pass cannot cover the same chunk twice"])
  }

  /** @type {ReviewProgressCoveredChunk[]} */
  const coveredChunks = []
  for (const chunkId of requestedChunkIds) {
    const entry = chunkMap.get(chunkId)
    if (entry === undefined) {
      throw new ReviewProgressValidationError([`pass references unknown chunk ${String(chunkId)}`])
    }
    if (entry.source.pendingReconciliation) {
      throw new ReviewProgressValidationError([
        `pass cannot cover chunk ${String(chunkId)} while its source is pending reconciliation`,
      ])
    }
    if (
      Number.isInteger(entry.chunk.coveredAtPass) &&
      entry.chunk.coveredContentHash === entry.chunk.contentHash &&
      !next.failures.some(
        (failure) =>
          failure.status === "open" &&
          failure.sourceId === entry.source.id &&
          resolvedFailureIds.has(failure.id)
      )
    ) {
      throw new ReviewProgressValidationError([
        `pass cannot cover already-completed chunk ${String(chunkId)}`,
      ])
    }

    coveredChunks.push({
      id: entry.chunk.id,
      contentHash: entry.chunk.contentHash,
      tokens: entry.chunk.tokens,
    })
  }

  const tokenCount = coveredChunks.reduce((total, chunk) => total + chunk.tokens, 0)
  if (tokenCount > REVIEW_PASS_TOTAL_TOKEN_BUDGET) {
    throw new ReviewProgressValidationError([
      `pass uses ${tokenCount} tokens, above the ${REVIEW_PASS_TOTAL_TOKEN_BUDGET}-token per-pass budget`,
    ])
  }

  const collectionPages = Object.fromEntries(
    Object.entries(reviewPass.collectionPages ?? {}).sort(([left], [right]) =>
      left.localeCompare(right)
    )
  )
  const collectionCursorTransitions = Object.fromEntries(
    Object.entries(reviewPass.collectionCursorTransitions ?? {})
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([collectionId, transitions]) => [collectionId, clone(transitions)])
  )
  const collectionTransitionFailures = collectReviewProgressCollectionTransitionFailures(
    manifest,
    next,
    collectionPages,
    collectionCursorTransitions
  )
  if (collectionTransitionFailures.length > 0) {
    throw new ReviewProgressValidationError(collectionTransitionFailures)
  }

  for (const covered of coveredChunks) {
    const entry = chunkMap.get(covered.id)
    if (entry === undefined) {
      throw new ReviewProgressValidationError([
        `covered chunk ${covered.id} disappeared during one review pass`,
      ])
    }
    entry.chunk.coveredAtPass = nextPass
    entry.chunk.coveredContentHash = entry.chunk.contentHash
  }
  const freshlyCoveredChunkIds = new Set(coveredChunks.map((chunk) => chunk.id))
  next.lineage.reusedChunkIds = next.lineage.reusedChunkIds.filter(
    (chunkId) => !freshlyCoveredChunkIds.has(chunkId)
  )

  const resolvedFindingIds = new Set(reviewPass.resolvedFindingIds ?? [])
  for (const findingId of resolvedFindingIds) {
    if (!next.findings.some((finding) => finding.id === findingId && finding.status === "open")) {
      throw new ReviewProgressValidationError([
        `pass cannot resolve unknown or terminal finding ${String(findingId)}`,
      ])
    }
  }
  for (const finding of next.findings) {
    if (finding.status === "open" && resolvedFindingIds.has(finding.id)) {
      finding.status = "resolved"
      finding.resolvedAtPass = nextPass
    }
  }

  const findings = reviewPass.findings ?? []
  for (const rawFinding of findings) {
    const entry = chunkMap.get(rawFinding.chunkId)
    if (entry === undefined || !requestedChunkIds.includes(rawFinding.chunkId)) {
      throw new ReviewProgressValidationError([
        `finding ${String(rawFinding.id)} must reference a chunk covered in the same pass`,
      ])
    }
    if (next.findings.some((finding) => finding.id === rawFinding.id)) {
      throw new ReviewProgressValidationError([`duplicate finding id ${String(rawFinding.id)}`])
    }
    next.findings.push({
      id: rawFinding.id,
      sourceId: entry.source.id,
      chunkId: entry.chunk.id,
      contentHash: entry.chunk.contentHash,
      summaryHash: rawFinding.summaryHash,
      status: "open",
      foundAtPass: nextPass,
    })
  }

  for (const failureId of resolvedFailureIds) {
    if (!next.failures.some((failure) => failure.id === failureId && failure.status === "open")) {
      throw new ReviewProgressValidationError([
        `pass cannot resolve unknown or terminal failure ${String(failureId)}`,
      ])
    }
  }
  for (const failure of next.failures) {
    if (resolvedFailureIds.has(failure.id)) {
      failure.status = "resolved"
      failure.resolvedAtPass = nextPass
    }
  }

  const failures = reviewPass.failures ?? []
  for (const rawFailure of failures) {
    if (!allowedFailureCodes.has(rawFailure.code)) {
      throw new ReviewProgressValidationError([
        `failure ${String(rawFailure.id)} uses unsupported code ${String(rawFailure.code)}`,
      ])
    }
    if (next.failures.some((failure) => failure.id === rawFailure.id)) {
      throw new ReviewProgressValidationError([`duplicate failure id ${String(rawFailure.id)}`])
    }
    next.failures.push({
      id: rawFailure.id,
      sourceId: rawFailure.sourceId,
      code: rawFailure.code,
      evidenceHash: rawFailure.evidenceHash,
      status: "open",
      detectedAtPass: nextPass,
    })
  }

  next.pass = nextPass
  next.parentManifestHash = manifest.manifestHash
  next.passes.push({
    number: nextPass,
    key: next.key,
    coveredChunks,
    tokenCount,
    collectionPages,
    collectionCursorTransitions,
  })

  const sealed = sealManifest(next)
  const failureResolutionFailures = collectReviewProgressFailureResolutionFailures(manifest, sealed)
  if (failureResolutionFailures.length > 0) {
    throw new ReviewProgressValidationError(failureResolutionFailures)
  }
  assertReviewProgressManifest(sealed)
  return sealed
}

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {ReviewProgressAction}
 */
export function getReviewProgressAction(manifest) {
  assertReviewProgressManifest(manifest)

  if (manifest.status === "changes_requested") {
    return {
      action: "changes_requested",
      verdict: "changes_requested",
      linearState: "In Review",
      nextOwner: "responder",
      addLabels: ["status:needs-review-response"],
      removeLabels: [],
      mergeAuthorized: false,
    }
  }

  if (manifest.status === "blocked") {
    return {
      action: "ticket_blocker",
      verdict: "blocked",
      linearState: "Needs Human Assistance",
      nextOwner: "recovery-operator",
      addLabels: ["status:needs-human"],
      removeLabels: ["status:needs-review-response"],
      mergeAuthorized: false,
    }
  }

  if (manifest.status === "complete") {
    return {
      action: "coverage_complete",
      verdict: null,
      linearState: "In Review",
      nextOwner: "reviewer/merger",
      addLabels: [],
      removeLabels: [],
      mergeAuthorized: false,
      requiredExternalGates: [
        "independent-review",
        "exact-head-signoff",
        "required-checks",
        "unresolved-threads",
        "mergeability",
      ],
    }
  }

  return {
    action: "continue_review",
    verdict: null,
    linearState: "In Review",
    nextOwner: "reviewer",
    addLabels: [],
    removeLabels: [],
    mergeAuthorized: false,
  }
}
