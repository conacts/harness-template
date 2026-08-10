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

export const allowedFailureCodes = new Set([
  "collection_error",
  "integrity_error",
  "truncated",
  "unreadable",
])
export const sha1Pattern = /^[0-9a-f]{40}$/u
export const sha256Pattern = /^[0-9a-f]{64}$/u
export const linearIssuePattern = /^HAR-[1-9][0-9]*$/u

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
    key: manifest.key,
    requiredSourceKinds: manifest.requiredSourceKinds,
    requiredCollectionKinds: manifest.requiredCollectionKinds,
    sources: manifest.sources.map(sourceInventoryRecord),
    collections: manifest.collections,
  })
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
