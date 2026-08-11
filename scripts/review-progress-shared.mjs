import { createHash } from "node:crypto"

/**
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressChunk} ReviewProgressChunk
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressCollection} ReviewProgressCollection
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressCoverage} ReviewProgressCoverage
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressManifest} ReviewProgressManifest
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSnapshotChunk} ReviewProgressSnapshotChunk
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSnapshotSource} ReviewProgressSnapshotSource
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSource} ReviewProgressSource
 */

export const REVIEW_PROGRESS_SCHEMA_VERSION = 1
export const REVIEW_PASS_ITEM_TOKEN_BUDGET = 10_000
export const REVIEW_PASS_TOTAL_TOKEN_BUDGET = 120_000
export const REVIEW_COLLECTION_PAGE_SIZE = 100
export const REVIEW_COLLECTION_PASS_PAGE_BUDGET = 10

/**
 * Review-progress offsets and budgets use one normalized-content code unit as
 * one conservative review token. This repository-owned count is deliberately
 * derivable from the lossless chunk span, so a caller cannot understate it.
 *
 * @param {number} start
 * @param {number} end
 */
export function calculateReviewProgressChunkTokenCount(start, end) {
  return end - start
}

export const REQUIRED_REVIEW_SOURCE_KINDS = Object.freeze([
  "diff",
  "changed_files",
  "linear_context",
  "linear_comments",
  "pr_comments",
  "reviews",
  "review_threads",
  "checks",
  "contracts",
  "verification",
])

export const REQUIRED_REVIEW_COLLECTION_KINDS = Object.freeze([
  "changed_files",
  "linear_comments",
  "pr_comments",
  "reviews",
  "review_threads",
  "checks",
])

export const AUTHENTICATED_GITHUB_COLLECTION_KINDS = Object.freeze([
  "changed_files",
  "pr_comments",
  "reviews",
  "review_threads",
  "checks",
])

export const allowedFailureCodes = new Set([
  "collection_error",
  "integrity_error",
  "truncated",
  "unreadable",
])
export const sha1Pattern = /^[0-9a-f]{40}$/u
export const sha256Pattern = /^[0-9a-f]{64}$/u
export const linearIssuePattern = /^HAR-[1-9][0-9]*$/u
export const repositoryPattern =
  /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?\/[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/u

export class ReviewProgressValidationError extends Error {
  /** @param {readonly string[]} failures */
  constructor(failures) {
    super(`Invalid codex-review-progress manifest:\n- ${failures.join("\n- ")}`)
    this.name = "ReviewProgressValidationError"
    this.failures = [...failures]
  }
}

/**
 * @param {unknown} value
 * @returns {unknown}
 */
export function canonicalize(value) {
  if (Array.isArray(value)) {
    /** @type {unknown[]} */
    const entries = []
    for (const entry of value) {
      entries.push(canonicalize(entry))
    }
    return entries
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalize(entry)])
    )
  }

  return value
}

/** @param {unknown} value */
export function hashReviewProgressValue(value) {
  const serialized = JSON.stringify(canonicalize(value))
  return createHash("sha256").update(serialized).digest("hex")
}

/** @param {ReviewProgressManifest} manifest */
export function hashReviewProgressManifest(manifest) {
  const { manifestHash: _manifestHash, ...body } = manifest
  return hashReviewProgressValue(body)
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function clone(value) {
  return structuredClone(value)
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
export function normalizeStringArray(value) {
  if (!Array.isArray(value)) {
    return []
  }

  /** @type {string[]} */
  const strings = []
  for (const entry of value) {
    if (typeof entry === "string") {
      strings.push(entry)
    }
  }
  return [...new Set(strings)].sort((left, right) => left.localeCompare(right))
}

/**
 * @param {ReviewProgressSnapshotChunk} chunk
 * @returns {ReviewProgressChunk}
 */
export function normalizeSnapshotChunk(chunk) {
  return {
    id: chunk.id,
    index: chunk.index,
    start: chunk.start,
    end: chunk.end,
    contentHash: chunk.contentHash,
    tokens: chunk.tokens,
    coveredAtPass: null,
    coveredContentHash: null,
  }
}

/**
 * @param {ReviewProgressSnapshotSource} source
 * @returns {ReviewProgressSource}
 */
export function normalizeSnapshotSource(source) {
  const chunks = source.chunks
    .map(normalizeSnapshotChunk)
    .sort((left, right) => left.index - right.index)

  return {
    id: source.id,
    kind: source.kind,
    contentHash: source.contentHash,
    contentLength: source.contentLength,
    collectionId: source.collectionId ?? null,
    pendingReconciliation: false,
    chunks,
  }
}

/**
 * @param {ReviewProgressCollection} collection
 * @returns {ReviewProgressCollection}
 */
export function normalizeSnapshotCollection(collection) {
  return {
    id: collection.id,
    kind: collection.kind,
    scanId: collection.scanId,
    snapshotHash: collection.snapshotHash,
    pageSize: collection.pageSize,
    pageCount: collection.pageCount,
    itemCount: collection.itemCount,
    lastCursor: collection.lastCursor ?? null,
    nextCursor: collection.nextCursor ?? null,
    exhausted: collection.exhausted,
    observedSourceIds: normalizeStringArray(collection.observedSourceIds),
  }
}

/** @param {ReviewProgressCollection} collection */
function collectionSnapshotState(collection) {
  return {
    snapshotHash: collection.snapshotHash,
    itemCount: collection.itemCount,
    lastCursor: collection.lastCursor,
    nextCursor: collection.nextCursor,
    exhausted: collection.exhausted,
    observedSourceIds: collection.observedSourceIds,
  }
}

/** @param {ReviewProgressCollection} collection */
function collectionCursorState(collection) {
  return {
    lastCursor: collection.lastCursor,
    nextCursor: collection.nextCursor,
    exhausted: collection.exhausted,
  }
}

/**
 * Validate the latest pass's collection-page ledger against the actual
 * collection transition. Page counts are cumulative within one scan, so a new
 * scan advances from zero while an existing scan advances from its prior
 * count.
 *
 * @param {ReviewProgressManifest} previous
 * @param {ReviewProgressManifest} current
 * @param {unknown} collectionPages
 * @param {unknown} collectionCursorTransitions
 * @returns {string[]}
 */
export function collectReviewProgressCollectionTransitionFailures(
  previous,
  current,
  collectionPages,
  collectionCursorTransitions
) {
  /** @type {string[]} */
  const failures = []
  if (!isPlainObject(collectionPages)) {
    return ["collectionPages must be an object"]
  }
  const cursorTransitionsByCollection = isPlainObject(collectionCursorTransitions)
    ? collectionCursorTransitions
    : {}
  if (!isPlainObject(collectionCursorTransitions)) {
    failures.push("collectionCursorTransitions must be an object")
  }

  const previousCollections = new Map(
    previous.collections.map((collection) => [collection.id, collection])
  )
  const previousCollectionsByKind = new Map(
    previous.collections.map((collection) => [collection.kind, collection])
  )
  const currentCollectionIds = new Set(current.collections.map((collection) => collection.id))
  const previousScanIds = new Set(previous.collectionScanHistory)
  const reviewKeyChanged = previous.key !== current.key
  const expectedScanHistory = normalizeStringArray([
    ...previous.collectionScanHistory,
    ...current.collections
      .filter((collection) => previousCollections.get(collection.id)?.scanId !== collection.scanId)
      .map((collection) => collection.scanId),
  ])
  if (
    hashReviewProgressValue(current.collectionScanHistory) !==
    hashReviewProgressValue(expectedScanHistory)
  ) {
    failures.push("collectionScanHistory does not match the prior manifest")
  }

  for (const [collectionId, pageCount] of Object.entries(collectionPages)) {
    if (!currentCollectionIds.has(collectionId)) {
      failures.push(`pass records pages for unknown collection ${collectionId}`)
    }
    if (
      !Number.isInteger(pageCount) ||
      pageCount < 0 ||
      pageCount > REVIEW_COLLECTION_PASS_PAGE_BUDGET
    ) {
      failures.push(`collection ${collectionId} uses an invalid per-pass page count`)
    }
  }
  for (const collectionId of Object.keys(cursorTransitionsByCollection)) {
    if (!currentCollectionIds.has(collectionId)) {
      failures.push(`pass records cursor transitions for unknown collection ${collectionId}`)
    }
  }

  for (const collection of current.collections) {
    const previousKindCollection = previousCollectionsByKind.get(collection.kind)
    if (previousKindCollection !== undefined && previousKindCollection.id !== collection.id) {
      failures.push(
        `collection kind ${collection.kind} changed stable id from ${previousKindCollection.id} to ${collection.id}`
      )
    }
    const previousCollection = previousCollections.get(collection.id)
    const continuesScan = previousCollection?.scanId === collection.scanId
    const hasCursorTransitions = Object.hasOwn(cursorTransitionsByCollection, collection.id)
    const rawCursorTransitions = cursorTransitionsByCollection[collection.id]
    /** @type {unknown[]} */
    const cursorTransitions = Array.isArray(rawCursorTransitions) ? rawCursorTransitions : []
    if (hasCursorTransitions && !Array.isArray(rawCursorTransitions)) {
      failures.push(`collection ${collection.id} cursor transitions must be an array`)
    }
    let pagesAdvanced = collection.pageCount

    if (continuesScan) {
      pagesAdvanced = collection.pageCount - previousCollection.pageCount
      if (pagesAdvanced < 0) {
        failures.push(`collection ${collection.id} pageCount moved backwards within one scan`)
        continue
      }

      const currentObservedSourceIds = new Set(collection.observedSourceIds)
      if (
        previousCollection.observedSourceIds.some(
          (sourceId) => !currentObservedSourceIds.has(sourceId)
        )
      ) {
        failures.push(
          `collection ${collection.id} observedSourceIds removed prior-page evidence within one scan`
        )
      }

      const snapshotChanged =
        hashReviewProgressValue(collectionSnapshotState(previousCollection)) !==
        hashReviewProgressValue(collectionSnapshotState(collection))
      if (pagesAdvanced === 0 && snapshotChanged) {
        failures.push(
          `collection ${collection.id} changed cursor, exhaustion, or snapshot state without page advancement`
        )
      }
      if (pagesAdvanced > 0 && previousCollection.exhausted) {
        failures.push(`collection ${collection.id} advanced after its scan was exhausted`)
      }
      if (
        pagesAdvanced === 1 &&
        !hasCursorTransitions &&
        collection.lastCursor !== previousCollection.nextCursor
      ) {
        failures.push(`collection ${collection.id} did not continue from its prior nextCursor`)
      }
      if (
        pagesAdvanced > 0 &&
        hashReviewProgressValue(collectionCursorState(previousCollection)) ===
          hashReviewProgressValue(collectionCursorState(collection))
      ) {
        failures.push(`collection ${collection.id} pageCount advanced without cursor advancement`)
      }
    } else {
      if (previousScanIds.has(collection.scanId)) {
        failures.push(`collection ${collection.id} reuses a prior scanId for a new scan`)
      }
      if (!hasCursorTransitions && collection.lastCursor !== null) {
        failures.push(
          `collection ${collection.id} did not start its new scan at the initial null cursor`
        )
      }
      if (pagesAdvanced === 0) {
        failures.push(`collection ${collection.id} must read an initial page for every new scan`)
      }
    }

    if (hasCursorTransitions && cursorTransitions.length !== pagesAdvanced) {
      failures.push(
        `collection ${collection.id} cursor-transition ledger does not match its ${pagesAdvanced}-page advancement`
      )
    } else if (!hasCursorTransitions && pagesAdvanced > 1) {
      failures.push(
        `collection ${collection.id} requires ${pagesAdvanced} cursor transitions for a multi-page advancement`
      )
    }
    if (hasCursorTransitions && cursorTransitions.length === pagesAdvanced) {
      let expectedCursor = continuesScan ? previousCollection.nextCursor : null
      let cursorLedgerValid = true
      /** @type {string | null | undefined} */
      let finalLastCursor
      /** @type {string | null | undefined} */
      let finalNextCursor
      for (const [index, transition] of cursorTransitions.entries()) {
        if (
          !isPlainObject(transition) ||
          (transition.lastCursor !== null && typeof transition.lastCursor !== "string") ||
          (transition.nextCursor !== null && typeof transition.nextCursor !== "string")
        ) {
          failures.push(`collection ${collection.id} cursor transition ${index + 1} is malformed`)
          cursorLedgerValid = false
          continue
        }
        if (transition.lastCursor !== expectedCursor) {
          failures.push(
            `collection ${collection.id} cursor transition ${index + 1} did not continue from the prior cursor`
          )
        }
        expectedCursor = transition.nextCursor
        finalLastCursor = transition.lastCursor
        finalNextCursor = transition.nextCursor
      }
      if (
        cursorLedgerValid &&
        (finalLastCursor !== collection.lastCursor || finalNextCursor !== collection.nextCursor)
      ) {
        failures.push(
          `collection ${collection.id} cursor-transition ledger does not match its final cursor state`
        )
      }
    }

    if (
      reviewKeyChanged &&
      current.requiredCollectionKinds.includes(collection.kind) &&
      (continuesScan || previousScanIds.has(collection.scanId))
    ) {
      failures.push(
        `collection ${collection.id} must use a fresh scanId after the base/head key changes`
      )
    }
    if (
      reviewKeyChanged &&
      current.requiredCollectionKinds.includes(collection.kind) &&
      pagesAdvanced === 0
    ) {
      failures.push(
        `collection ${collection.id} must scan at least one page after the base/head key changes`
      )
    }

    if (pagesAdvanced > REVIEW_COLLECTION_PASS_PAGE_BUDGET) {
      failures.push(
        `collection ${collection.id} advanced ${pagesAdvanced} pages above the per-pass budget`
      )
    }

    if (Object.hasOwn(collectionPages, collection.id)) {
      if (collectionPages[collection.id] !== pagesAdvanced) {
        failures.push(
          `collection ${collection.id} ledger does not match its ${pagesAdvanced}-page advancement`
        )
      }
    } else if (pagesAdvanced > 0) {
      failures.push(
        `collection ${collection.id} omitted its ${pagesAdvanced}-page advancement from the pass ledger`
      )
    }
  }

  return failures
}

/** @param {ReviewProgressSource} source */
export function sourceInventoryRecord(source) {
  return {
    id: source.id,
    kind: source.kind,
    contentHash: source.contentHash,
    contentLength: source.contentLength,
    collectionId: source.collectionId,
    pendingReconciliation: source.pendingReconciliation,
    chunks: source.chunks.map((chunk) => ({
      id: chunk.id,
      index: chunk.index,
      start: chunk.start,
      end: chunk.end,
      contentHash: chunk.contentHash,
      tokens: chunk.tokens,
    })),
  }
}

/** @param {ReviewProgressManifest} manifest */
export function calculateInventoryHash(manifest) {
  return hashReviewProgressValue({
    repository: manifest.repository,
    key: manifest.key,
    requiredSourceKinds: manifest.requiredSourceKinds,
    requiredCollectionKinds: manifest.requiredCollectionKinds,
    collectionScanHistory: manifest.collectionScanHistory,
    sources: manifest.sources.map(sourceInventoryRecord),
    collections: manifest.collections,
  })
}

/**
 * Require a newly resolved required-input failure to carry fresh proof in the
 * resolving pass. Source failures need current-hash chunk coverage; collection
 * failures (including a source removed by an exhausted replacement scan) need
 * actual page/cursor advancement.
 *
 * @param {ReviewProgressManifest} previous
 * @param {ReviewProgressManifest} current
 * @returns {string[]}
 */
export function collectReviewProgressFailureResolutionFailures(previous, current) {
  /** @type {string[]} */
  const failures = []
  const latestPass = current.passes.at(-1)
  const coveredChunkIds = new Set(
    Array.isArray(latestPass?.coveredChunks)
      ? latestPass.coveredChunks.map((chunk) => chunk.id)
      : []
  )
  const collectionPages = isPlainObject(latestPass?.collectionPages)
    ? latestPass.collectionPages
    : {}
  const currentSources = new Map(current.sources.map((source) => [source.id, source]))
  const previousSources = new Map(previous.sources.map((source) => [source.id, source]))
  const currentCollections = new Map(
    current.collections.map((collection) => [collection.id, collection])
  )

  for (const previousFailure of previous.failures) {
    const currentFailure = current.failures.find((failure) => failure.id === previousFailure.id)
    if (
      previousFailure.status !== "open" ||
      currentFailure?.status !== "resolved" ||
      currentFailure.resolvedAtPass !== current.pass
    ) {
      continue
    }

    const currentSource = currentSources.get(previousFailure.sourceId)
    if (currentSource !== undefined) {
      if (
        !currentSource.chunks.every(
          (chunk) => chunk.coveredAtPass === current.pass && coveredChunkIds.has(chunk.id)
        )
      ) {
        failures.push(
          `review-progress failure ${previousFailure.id} resolved without full current-pass coverage for source ${previousFailure.sourceId}`
        )
      }
      continue
    }

    const directCollection = currentCollections.get(previousFailure.sourceId)
    const removedSourceCollectionId = previousSources.get(previousFailure.sourceId)?.collectionId
    const collectionId = directCollection?.id ?? removedSourceCollectionId
    if (
      collectionId === null ||
      collectionId === undefined ||
      !Number.isInteger(collectionPages[collectionId]) ||
      collectionPages[collectionId] <= 0
    ) {
      failures.push(
        `review-progress failure ${previousFailure.id} resolved without current-pass source coverage or collection advancement`
      )
    }
  }

  return failures
}

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {ReviewProgressCoverage}
 */
export function collectCoverage(manifest) {
  /** @type {ReviewProgressCoverage["completedChunks"]} */
  const completedChunks = []
  /** @type {string[]} */
  const remainingChunkIds = []
  /** @type {string[]} */
  const completedSourceIds = []

  for (const source of manifest.sources) {
    const chunks = source.chunks
    let sourceComplete = !source.pendingReconciliation && chunks.length > 0

    for (const chunk of chunks) {
      if (
        !source.pendingReconciliation &&
        Number.isInteger(chunk.coveredAtPass) &&
        chunk.coveredContentHash === chunk.contentHash
      ) {
        completedChunks.push({
          id: chunk.id,
          contentHash: chunk.contentHash,
          coveredAtPass: chunk.coveredAtPass,
        })
      } else {
        sourceComplete = false
        remainingChunkIds.push(chunk.id)
      }
    }

    if (sourceComplete) {
      completedSourceIds.push(source.id)
    }
  }

  completedChunks.sort((left, right) => String(left.id).localeCompare(String(right.id)))
  remainingChunkIds.sort((left, right) => String(left).localeCompare(String(right)))
  completedSourceIds.sort((left, right) => String(left).localeCompare(String(right)))

  return { completedChunks, remainingChunkIds, completedSourceIds }
}

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {string[]}
 */
export function collectReviewProgressIncompleteReasons(manifest) {
  /** @type {string[]} */
  const reasons = []
  const sources = manifest.sources
  const collections = manifest.collections
  const presentSourceKinds = new Set(sources.map((source) => source.kind))
  const presentCollectionKinds = new Set(collections.map((collection) => collection.kind))

  for (const kind of manifest.requiredSourceKinds) {
    if (!presentSourceKinds.has(kind)) {
      reasons.push(`required source kind ${kind} is missing`)
    }
  }

  for (const kind of manifest.requiredCollectionKinds) {
    if (!presentCollectionKinds.has(kind)) {
      reasons.push(`required collection kind ${kind} is missing`)
    }
  }

  for (const source of sources) {
    if (source.pendingReconciliation) {
      reasons.push(`source ${String(source.id)} is pending reconciliation`)
    }
  }

  const coverage = collectCoverage(manifest)
  for (const chunkId of coverage.remainingChunkIds) {
    reasons.push(`chunk ${String(chunkId)} is not covered at its current hash`)
  }

  for (const collection of collections) {
    if (!collection.exhausted || collection.nextCursor !== null) {
      reasons.push(`collection ${String(collection.id)} is not exhausted`)
    }
  }

  return reasons
}

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {ReviewProgressManifest["status"]}
 */
export function calculateStatus(manifest) {
  const findings = manifest.findings
  const failures = manifest.failures

  if (findings.some((finding) => finding.status === "open")) {
    return "changes_requested"
  }

  if (failures.some((failure) => failure.status === "open")) {
    return "blocked"
  }

  return collectReviewProgressIncompleteReasons(manifest).length === 0 ? "complete" : "in_progress"
}
