import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import test from "node:test"

import {
  REQUIRED_REVIEW_COLLECTION_KINDS,
  REQUIRED_REVIEW_SOURCE_KINDS,
  REVIEW_PASS_TOTAL_TOKEN_BUDGET,
  ReviewProgressValidationError,
  advanceReviewProgress,
  calculateReviewProgressChunkTokenCount,
  createReviewProgressManifest,
  getReviewProgressAction,
  hashReviewProgressManifest,
  hashReviewProgressValue,
} from "./review-progress.mjs"
import {
  REVIEW_PROGRESS_COMMENT_CHAR_LIMIT,
  assertReviewProgressChain,
  parseReviewProgressMarkers,
  serializeReviewProgressMarker,
  serializeReviewProgressMarkers,
} from "./review-progress-marker.mjs"
import {
  assertReviewProgressComplete,
  validateReviewProgressManifest,
} from "./review-progress-validation.mjs"
import {
  calculateInventoryHash,
  calculateStatus,
  collectCoverage,
  isPlainObject,
} from "./review-progress-shared.mjs"

/**
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressCollection} ReviewProgressCollection
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressManifest} ReviewProgressManifest
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSnapshot} ReviewProgressSnapshot
 * @typedef {import("./review-progress-types.d.ts").ReviewProgressSnapshotSource} ReviewProgressSnapshotSource
 */

const baseSha = "a".repeat(40)
const headSha = "b".repeat(40)
const nextBaseSha = "c".repeat(40)
const nextHeadSha = "d".repeat(40)
const initialTime = "2026-08-10T12:00:00.000Z"
const trustedReviewAuthor = "chatgpt-codex-connector"
const repository = "conacts/harness-template"

function createGitHubCliStub() {
  const directory = mkdtempSync(join(tmpdir(), "review-progress-gh-"))
  const executable = join(directory, "gh")
  const transcriptPath = join(directory, "transcript.json")
  writeFileSync(
    executable,
    `#!/usr/bin/env node
const { readFileSync } = require("node:fs")
const transcript = JSON.parse(readFileSync(process.env.REVIEW_PROGRESS_GITHUB_STUB_FILE, "utf8"))
const endpoint = process.argv.at(-1) ?? ""
const args = process.argv.slice(2)
const github = transcript.github ?? {}
if (args.includes("graphql")) {
  process.stdout.write(JSON.stringify([{
    data: { repository: { pullRequest: { reviewThreads: { nodes: github.reviewThreads ?? [] } } } },
  }]))
} else if (endpoint.includes("/files?")) {
  process.stdout.write(JSON.stringify([github.files ?? []]))
} else if (endpoint.includes("/reviews?")) {
  process.stdout.write(JSON.stringify([github.reviews ?? []]))
} else if (endpoint.includes("/check-runs?")) {
  const checkRuns = github.checkRuns ?? []
  process.stdout.write(JSON.stringify([{ total_count: checkRuns.length, check_runs: checkRuns }]))
} else if (endpoint.includes("/status?")) {
  process.stdout.write(JSON.stringify({ statuses: github.statuses ?? [] }))
} else if (endpoint.includes("/pulls/")) {
  process.stdout.write(JSON.stringify({
    number: transcript.pullRequest,
    user: transcript.pullRequestAuthor,
    base: { sha: transcript.baseSha },
    head: { sha: transcript.headSha },
  }))
} else if (endpoint.includes("/issues/") && endpoint.includes("/comments")) {
  process.stdout.write(JSON.stringify([transcript.comments.map((comment) => ({
    id: comment.id,
    user: comment.author,
    body: comment.body,
  }))]))
} else {
  process.exitCode = 2
}
`
  )
  chmodSync(executable, 0o755)

  return {
    /** @param {ReturnType<typeof makeCommentTranscript>} transcript */
    envFor(transcript) {
      writeFileSync(transcriptPath, JSON.stringify(transcript))
      return {
        ...process.env,
        PATH: `${directory}${delimiter}${process.env.PATH ?? ""}`,
        REVIEW_PROGRESS_GITHUB_STUB_FILE: transcriptPath,
      }
    },
    cleanup() {
      rmSync(directory, { recursive: true, force: true })
    },
  }
}

/**
 * @param {Array<{ id: string | number, author: { login: string }, body: string }>} comments
 */
function makeProviderSnapshotHashes(comments = []) {
  const nonMarkerComments = comments.filter(
    (comment) => !/<!--\s*codex-review-progress(?:-part)?\b/u.test(comment.body)
  )
  return {
    changed_files: hashReviewProgressValue([]),
    pr_comments: hashReviewProgressValue(
      nonMarkerComments.map((comment) => ({
        id: comment.id,
        author: comment.author.login,
        body: comment.body,
        createdAt: undefined,
        updatedAt: undefined,
      }))
    ),
    reviews: hashReviewProgressValue([]),
    review_threads: hashReviewProgressValue([]),
    checks: hashReviewProgressValue({ checkRuns: [], statuses: [] }),
  }
}

/**
 * @param {string[]} bodies
 * @param {{ author?: string, pullRequestAuthor?: string, pullRequest?: number, repository?: string, base?: string, head?: string, providerSnapshotHashes?: Record<string, string>, github?: Record<string, unknown[]> }} [options]
 */
function makeCommentTranscript(bodies, options = {}) {
  const comments = bodies.map((body, index) => ({
    id: `comment:${String(index + 1)}`,
    author: { login: options.author ?? trustedReviewAuthor },
    body,
  }))
  return {
    repository: options.repository ?? repository,
    pullRequest: options.pullRequest ?? 240,
    baseSha: options.base ?? baseSha,
    headSha: options.head ?? headSha,
    pullRequestAuthor: { login: options.pullRequestAuthor ?? "pull-request-author" },
    providerSnapshotHashes: options.providerSnapshotHashes ?? makeProviderSnapshotHashes(comments),
    github: options.github,
    comments,
  }
}

/** @param {ReviewProgressManifest[]} manifests */
function makeManifestTranscript(manifests) {
  const latest = manifests.at(-1)
  return makeCommentTranscript(
    manifests.flatMap((manifest) => serializeReviewProgressMarkers(manifest)),
    {
      repository: latest?.repository,
      pullRequest: latest?.pullRequest,
      base: latest?.baseSha,
      head: latest?.headSha,
    }
  )
}

/**
 * @param {string} input
 * @returns {Record<string, unknown>}
 */
function parseObjectJson(input) {
  /** @type {unknown} */
  const parsed = JSON.parse(input)
  assert.ok(isPlainObject(parsed))
  return parsed
}

/**
 * @param {{ kind: string, id?: string, tokens?: number[], version?: string }} options
 * @returns {ReviewProgressSnapshotSource}
 */
function makeSource({ kind, id = `source:${kind}:primary`, tokens = [1], version = "v1" }) {
  const collectionId = REQUIRED_REVIEW_COLLECTION_KINDS.includes(kind) ? `collection:${kind}` : null
  let start = 0
  const chunks = tokens.map((tokenCount, index) => {
    const length = tokenCount
    const end = start + length
    const chunk = {
      id: `${id}#${String(index).padStart(4, "0")}:${start}-${end}`,
      index,
      start,
      end,
      contentHash: hashReviewProgressValue({ id, version, index, tokenCount }),
      tokens: calculateReviewProgressChunkTokenCount(start, end),
    }
    start = end
    return chunk
  })

  return {
    id,
    kind,
    contentHash: hashReviewProgressValue({ id, version, chunks }),
    contentLength: start,
    collectionId,
    chunks,
  }
}

/**
 * @param {string} kind
 * @param {string[]} sourceIds
 * @param {{ scanId?: string, snapshotHash?: string, pageSize?: number, pageCount?: number, itemCount?: number, lastCursor?: string | null, nextCursor?: string | null, exhausted?: boolean, observedSourceIds?: string[] }} [overrides]
 * @returns {ReviewProgressCollection}
 */
function makeCollection(kind, sourceIds, overrides = {}) {
  const scanId = overrides.scanId ?? `scan:${kind}:v1`
  return {
    id: `collection:${kind}`,
    kind,
    scanId,
    snapshotHash: hashReviewProgressValue({ kind, sourceIds, version: "v1" }),
    pageSize: 100,
    pageCount: 1,
    itemCount: sourceIds.length,
    lastCursor: null,
    nextCursor: null,
    exhausted: true,
    observedSourceIds: sourceIds,
    ...overrides,
  }
}

/**
 * @param {{ diffTokens?: number[], recordedAt?: string, sources?: ReviewProgressSnapshotSource[], collections?: ReviewProgressCollection[], base?: string, head?: string, linearIssue?: string, pullRequest?: number, repository?: string }} [options]
 * @returns {ReviewProgressSnapshot}
 */
function makeSnapshot({
  diffTokens = [1],
  recordedAt = initialTime,
  sources: sourceOverrides = [],
  collections: collectionOverrides = [],
  base = baseSha,
  head = headSha,
  linearIssue = "HAR-229",
  pullRequest = 240,
  repository: repositoryOverride = repository,
} = {}) {
  const overrideByKind = new Map(sourceOverrides.map((source) => [source.kind, source]))
  const sources = REQUIRED_REVIEW_SOURCE_KINDS.map(
    (kind) =>
      overrideByKind.get(kind) ?? makeSource({ kind, tokens: kind === "diff" ? diffTokens : [0] })
  )
  for (const source of sourceOverrides) {
    if (!REQUIRED_REVIEW_SOURCE_KINDS.includes(source.kind)) {
      sources.push(source)
    }
  }

  const collectionOverrideByKind = new Map(
    collectionOverrides.map((collection) => [collection.kind, collection])
  )
  const collections = REQUIRED_REVIEW_COLLECTION_KINDS.map((kind) => {
    const sourceIds = sources
      .filter((source) => source.collectionId === `collection:${kind}`)
      .map((source) => source.id)
      .sort((left, right) => left.localeCompare(right))
    return collectionOverrideByKind.get(kind) ?? makeCollection(kind, sourceIds)
  })

  return {
    repository: repositoryOverride,
    linearIssue,
    pullRequest,
    baseSha: base,
    headSha: head,
    recordedAt,
    providerSnapshotHashes: makeProviderSnapshotHashes(),
    sources,
    collections,
  }
}

/**
 * @param {ReviewProgressSnapshot} snapshot
 * @param {string} version
 * @returns {ReviewProgressCollection[]}
 */
function makeFreshCollections(snapshot, version) {
  return REQUIRED_REVIEW_COLLECTION_KINDS.map((kind) => {
    const sourceIds = snapshot.sources
      .filter((source) => source.collectionId === `collection:${kind}`)
      .map((source) => source.id)
      .sort((left, right) => left.localeCompare(right))
    return makeCollection(kind, sourceIds, {
      scanId: `scan:${kind}:${version}`,
      snapshotHash: hashReviewProgressValue({ kind, sourceIds, version }),
    })
  })
}

/** @param {readonly ReviewProgressCollection[]} collections */
function pageLedger(collections) {
  return Object.fromEntries(collections.map((collection) => [collection.id, collection.pageCount]))
}

/**
 * @param {ReviewProgressManifest} manifest
 * @returns {string[]}
 */
function allRemainingChunkIds(manifest) {
  return [...manifest.remainingChunkIds]
}

void test("advances a review larger than 120k through bounded passes without human routing", () => {
  const snapshot = makeSnapshot({ diffTokens: Array.from({ length: 13 }, () => 10_000) })
  const initial = createReviewProgressManifest(snapshot)
  const diffSource = initial.sources.find((source) => source.kind === "diff")
  const firstPassChunkIds = diffSource.chunks.slice(0, 12).map((chunk) => chunk.id)

  assert.throws(
    () =>
      advanceReviewProgress(initial, snapshot, {
        coveredChunkIds: diffSource.chunks.map((chunk) => chunk.id),
        collectionPages: {},
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("120000-token per-pass budget")
  )

  const firstPass = advanceReviewProgress(
    initial,
    { ...snapshot, recordedAt: "2026-08-10T12:10:00.000Z" },
    { coveredChunkIds: firstPassChunkIds, collectionPages: {} }
  )

  assert.equal(firstPass.passes[0].tokenCount, REVIEW_PASS_TOTAL_TOKEN_BUDGET)
  assert.equal(firstPass.status, "in_progress")
  assert.deepEqual(getReviewProgressAction(firstPass), {
    action: "continue_review",
    verdict: null,
    linearState: "In Review",
    nextOwner: "reviewer",
    addLabels: [],
    removeLabels: [],
    mergeAuthorized: false,
  })

  const secondPass = advanceReviewProgress(
    firstPass,
    { ...snapshot, recordedAt: "2026-08-10T12:20:00.000Z" },
    { coveredChunkIds: allRemainingChunkIds(firstPass), collectionPages: {} }
  )

  assert.equal(secondPass.status, "complete")
  assert.equal(secondPass.passes[1].tokenCount, 10_000)
  assert.equal(secondPass.completedChunks.length, 22)
  assert.deepEqual(secondPass.remainingChunkIds, [])
  const finalAction = getReviewProgressAction(secondPass)
  assert.equal(finalAction.mergeAuthorized, false)
  if (finalAction.action !== "coverage_complete") {
    assert.fail("complete coverage must return the coverage_complete action")
  }
  assert.ok(finalAction.requiredExternalGates.includes("exact-head-signoff"))
  assert.equal(assertReviewProgressComplete(secondPass), secondPass)

  const parsed = parseReviewProgressMarkers(
    makeManifestTranscript([initial, firstPass, secondPass])
  )
  assert.equal(parsed.length, 3)
  assert.equal(parsed.at(-1).manifestHash, secondPass.manifestHash)
})

void test("requires every collection to be exhausted before completion", () => {
  const prCommentsSource = makeSource({ kind: "pr_comments", tokens: [1] })
  const openComments = makeCollection("pr_comments", [prCommentsSource.id], {
    lastCursor: null,
    nextCursor: "cursor:pr-comments:101",
    exhausted: false,
  })
  const snapshot = makeSnapshot({
    sources: [prCommentsSource],
    collections: [openComments],
  })
  const initial = createReviewProgressManifest(snapshot)
  const reviewed = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  assert.equal(reviewed.status, "in_progress")
  assert.throws(
    () => assertReviewProgressComplete(reviewed),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("collection collection:pr_comments is not exhausted")
  )
  assert.throws(
    () =>
      advanceReviewProgress(initial, snapshot, {
        coveredChunkIds: [],
        collectionPages: { "collection:pr_comments": 11 },
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("invalid per-pass page count")
  )
})

void test("rejects reconciliation across repository, Linear issue, or pull-request identities", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)

  assert.throws(
    () =>
      advanceReviewProgress(
        initial,
        { ...snapshot, repository: "other/harness-template" },
        {
          coveredChunkIds: [],
          collectionPages: {},
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "snapshot repository other/harness-template does not match manifest conacts/harness-template"
      )
  )
  assert.throws(
    () =>
      advanceReviewProgress(
        initial,
        { ...snapshot, linearIssue: "HAR-230" },
        {
          coveredChunkIds: [],
          collectionPages: {},
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("snapshot Linear issue HAR-230 does not match manifest HAR-229")
  )
  assert.throws(
    () =>
      advanceReviewProgress(
        initial,
        { ...snapshot, pullRequest: 241 },
        {
          coveredChunkIds: [],
          collectionPages: {},
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("snapshot pull request 241 does not match manifest 240")
  )
})

void test("rejects trusted review evidence imported from another repository", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const marker = serializeReviewProgressMarker(initial)

  assert.throws(
    () =>
      parseReviewProgressMarkers(
        makeCommentTranscript([marker], { repository: "other/harness-template" })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "transcript repository other/harness-template does not match marker conacts/harness-template"
      )
  )

  const complete = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })
  const forgedRepository = structuredClone(complete)
  forgedRepository.repository = "other/harness-template"
  forgedRepository.inventoryHash = calculateInventoryHash(forgedRepository)
  forgedRepository.manifestHash = hashReviewProgressManifest(forgedRepository)
  assert.throws(
    () => assertReviewProgressChain([initial, forgedRepository]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("chain changed its repository, Linear issue, or pull request")
  )
})

void test("requires every collection to rescan on a changed key while reusing unchanged chunks", () => {
  const initialSnapshot = makeSnapshot()
  const initial = createReviewProgressManifest(initialSnapshot)
  const complete = advanceReviewProgress(initial, initialSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })
  assert.equal(complete.status, "complete")

  const changedDiff = makeSource({ kind: "diff", tokens: [2], version: "v2" })
  const originalDiff = initialSnapshot.sources.find((source) => source.kind === "diff")
  const changedChecks = makeSource({ kind: "checks", tokens: [1], version: "v2" })
  const originalPrComments = initialSnapshot.sources.find((source) => source.kind === "pr_comments")
  const newPrComment = makeSource({
    kind: "pr_comments",
    id: "source:pr_comments:new-42",
    tokens: [1],
    version: "v2",
  })
  const conversationCollection = makeCollection(
    "pr_comments",
    [originalPrComments.id, newPrComment.id],
    {
      scanId: "scan:pr_comments:v2",
      snapshotHash: hashReviewProgressValue({ comments: [originalPrComments.id, newPrComment.id] }),
      itemCount: 2,
    }
  )
  const changedSnapshot = makeSnapshot({
    base: nextBaseSha,
    head: nextHeadSha,
    recordedAt: "2026-08-10T13:00:00.000Z",
    sources: [changedDiff, changedChecks, newPrComment],
    collections: [conversationCollection],
  })
  changedSnapshot.sources.push(originalPrComments)
  changedSnapshot.sources.sort((left, right) => left.id.localeCompare(right.id))

  assert.throws(
    () =>
      advanceReviewProgress(complete, changedSnapshot, {
        coveredChunkIds: [],
        collectionPages: {},
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("must use a fresh scanId after the base/head key changes")
  )

  changedSnapshot.collections = makeFreshCollections(changedSnapshot, "changed-head")
  const staleChecks = makeCollection(
    "checks",
    changedSnapshot.sources
      .filter((source) => source.collectionId === "collection:checks")
      .map((source) => source.id)
  )
  changedSnapshot.collections = changedSnapshot.collections.map((collection) =>
    collection.kind === "checks" ? staleChecks : collection
  )
  assert.throws(
    () =>
      advanceReviewProgress(complete, changedSnapshot, {
        coveredChunkIds: [],
        collectionPages: pageLedger(changedSnapshot.collections),
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("collection collection:checks must use a fresh scanId")
  )

  changedSnapshot.collections = makeFreshCollections(changedSnapshot, "changed-head")

  const reconciled = advanceReviewProgress(complete, changedSnapshot, {
    coveredChunkIds: [],
    collectionPages: pageLedger(changedSnapshot.collections),
  })

  assert.equal(reconciled.key, `${nextBaseSha}:${nextHeadSha}`)
  assert.equal(reconciled.status, "in_progress")
  assert.ok(reconciled.lineage.reusedChunkIds.includes("source:contracts:primary#0000:0-0"))
  assert.ok(reconciled.lineage.invalidatedChunkIds.includes(originalDiff.chunks[0].id))
  assert.ok(reconciled.remainingChunkIds.includes(changedDiff.chunks[0].id))
  assert.ok(reconciled.remainingChunkIds.includes(changedChecks.chunks[0].id))
  assert.ok(reconciled.remainingChunkIds.includes(newPrComment.chunks[0].id))
  assert.equal(getReviewProgressAction(reconciled).action, "continue_review")

  const dishonestLineage = structuredClone(reconciled)
  dishonestLineage.lineage.reusedChunkIds = []
  dishonestLineage.manifestHash = hashReviewProgressManifest(dishonestLineage)
  const dishonestTranscript = makeManifestTranscript([initial, complete, dishonestLineage])
  assert.throws(
    () => parseReviewProgressMarkers(dishonestTranscript),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("reusedChunkIds does not match the prior manifest")
  )

  const completedChangedHead = advanceReviewProgress(
    reconciled,
    { ...changedSnapshot, recordedAt: "2026-08-10T13:10:00.000Z" },
    { coveredChunkIds: allRemainingChunkIds(reconciled), collectionPages: {} }
  )
  assert.equal(completedChangedHead.status, "complete")
})

void test("binds the page ledger to actual cursor advancement", () => {
  const prCommentsSource = makeSource({ kind: "pr_comments", tokens: [1] })
  const openComments = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 1,
    lastCursor: null,
    nextCursor: "cursor:pr-comments:101",
    exhausted: false,
  })
  const snapshot = makeSnapshot({
    sources: [prCommentsSource],
    collections: [openComments],
  })
  const initial = createReviewProgressManifest(snapshot)
  const reviewed = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const nextOpenComments = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 2,
    lastCursor: "cursor:pr-comments:101",
    nextCursor: "cursor:pr-comments:201",
    exhausted: false,
  })
  const nextOpenSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [prCommentsSource],
    collections: [nextOpenComments],
  })

  const multiPageComments = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 3,
    lastCursor: "cursor:pr-comments:201",
    nextCursor: "cursor:pr-comments:301",
    exhausted: false,
  })
  const multiPageSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:15:00.000Z",
    sources: [prCommentsSource],
    collections: [multiPageComments],
  })
  assert.throws(
    () =>
      advanceReviewProgress(reviewed, multiPageSnapshot, {
        coveredChunkIds: [],
        collectionPages: { "collection:pr_comments": 2 },
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("requires 2 cursor transitions")
  )
  assert.throws(
    () =>
      advanceReviewProgress(reviewed, multiPageSnapshot, {
        coveredChunkIds: [],
        collectionPages: { "collection:pr_comments": 2 },
        collectionCursorTransitions: {
          "collection:pr_comments": [
            {
              lastCursor: "cursor:pr-comments:101",
              nextCursor: "cursor:pr-comments:201",
            },
            {
              lastCursor: "cursor:pr-comments:unrelated",
              nextCursor: "cursor:pr-comments:301",
            },
          ],
        },
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("cursor transition 2 did not continue from the prior cursor")
  )
  const multiPageAdvance = advanceReviewProgress(reviewed, multiPageSnapshot, {
    coveredChunkIds: [],
    collectionPages: { "collection:pr_comments": 2 },
    collectionCursorTransitions: {
      "collection:pr_comments": [
        {
          lastCursor: "cursor:pr-comments:101",
          nextCursor: "cursor:pr-comments:201",
        },
        {
          lastCursor: "cursor:pr-comments:201",
          nextCursor: "cursor:pr-comments:301",
        },
      ],
    },
  })
  assert.equal(multiPageAdvance.status, "in_progress")
  const forgedMultiPageAdvance = structuredClone(multiPageAdvance)
  forgedMultiPageAdvance.passes.at(-1).collectionCursorTransitions[
    "collection:pr_comments"
  ][1].lastCursor = "cursor:pr-comments:forged"
  forgedMultiPageAdvance.manifestHash = hashReviewProgressManifest(forgedMultiPageAdvance)
  assert.throws(
    () => assertReviewProgressChain([initial, reviewed, forgedMultiPageAdvance]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("cursor transition 2 did not continue from the prior cursor")
  )

  const skippedCursor = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 2,
    lastCursor: "cursor:pr-comments:unrelated",
    nextCursor: "cursor:pr-comments:201",
    exhausted: false,
  })
  assert.throws(
    () =>
      advanceReviewProgress(
        reviewed,
        makeSnapshot({ sources: [prCommentsSource], collections: [skippedCursor] }),
        {
          coveredChunkIds: [],
          collectionPages: { "collection:pr_comments": 1 },
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("did not continue from its prior nextCursor")
  )

  assert.throws(
    () =>
      advanceReviewProgress(reviewed, nextOpenSnapshot, {
        coveredChunkIds: [],
        collectionPages: {},
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("omitted its 1-page advancement")
  )
  assert.throws(
    () =>
      advanceReviewProgress(reviewed, nextOpenSnapshot, {
        coveredChunkIds: [],
        collectionPages: { "collection:pr_comments": 2 },
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("ledger does not match its 1-page advancement")
  )

  const oversizedJump = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 12,
    lastCursor: "cursor:pr-comments:1101",
    nextCursor: "cursor:pr-comments:1201",
    exhausted: false,
  })
  assert.throws(
    () =>
      advanceReviewProgress(
        reviewed,
        makeSnapshot({ sources: [prCommentsSource], collections: [oversizedJump] }),
        {
          coveredChunkIds: [],
          collectionPages: { "collection:pr_comments": 11 },
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("advanced 11 pages above the per-pass budget")
  )

  const unscannedExhaustion = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 1,
    lastCursor: "cursor:pr-comments:100",
    nextCursor: null,
    exhausted: true,
  })
  assert.throws(
    () =>
      advanceReviewProgress(
        reviewed,
        makeSnapshot({ sources: [prCommentsSource], collections: [unscannedExhaustion] }),
        { coveredChunkIds: [], collectionPages: {} }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "changed cursor, exhaustion, or snapshot state without page advancement"
      )
  )

  const unscannedReplacement = makeCollection("pr_comments", [prCommentsSource.id], {
    scanId: "scan:pr_comments:replacement",
    pageCount: 0,
    lastCursor: null,
    nextCursor: null,
    exhausted: true,
  })
  assert.throws(
    () =>
      advanceReviewProgress(
        reviewed,
        makeSnapshot({ sources: [prCommentsSource], collections: [unscannedReplacement] }),
        { coveredChunkIds: [], collectionPages: {} }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("must read an initial page for every new scan")
  )

  const unscannedOpenReplacement = makeCollection("pr_comments", [prCommentsSource.id], {
    scanId: "scan:pr_comments:open-replacement",
    pageCount: 0,
    lastCursor: null,
    nextCursor: "cursor:pr-comments:attacker-selected",
    exhausted: false,
  })
  assert.throws(
    () =>
      advanceReviewProgress(
        reviewed,
        makeSnapshot({
          sources: [prCommentsSource],
          collections: [unscannedOpenReplacement],
        }),
        { coveredChunkIds: [], collectionPages: {} }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("must read an initial page for every new scan")
  )

  const skippedFreshScanStart = makeCollection("pr_comments", [prCommentsSource.id], {
    scanId: "scan:pr_comments:skipped-start",
    pageCount: 1,
    lastCursor: "cursor:pr-comments:skipped",
    nextCursor: null,
    exhausted: true,
  })
  assert.throws(
    () =>
      advanceReviewProgress(
        reviewed,
        makeSnapshot({ sources: [prCommentsSource], collections: [skippedFreshScanStart] }),
        {
          coveredChunkIds: [],
          collectionPages: { "collection:pr_comments": 1 },
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("did not start its new scan at the initial null cursor")
  )

  const exhaustedComments = makeCollection("pr_comments", [prCommentsSource.id], {
    pageCount: 2,
    lastCursor: "cursor:pr-comments:101",
    nextCursor: null,
    exhausted: true,
  })
  const exhaustedSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:20:00.000Z",
    sources: [prCommentsSource],
    collections: [exhaustedComments],
  })
  const complete = advanceReviewProgress(reviewed, exhaustedSnapshot, {
    coveredChunkIds: [],
    collectionPages: { "collection:pr_comments": 1 },
  })
  assert.equal(complete.status, "complete")

  const dishonestLedger = structuredClone(complete)
  dishonestLedger.passes.at(-1).collectionPages["collection:pr_comments"] = 0
  dishonestLedger.manifestHash = hashReviewProgressManifest(dishonestLedger)
  const transcript = makeManifestTranscript([initial, reviewed, dishonestLedger])
  assert.throws(
    () => parseReviewProgressMarkers(transcript),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("ledger does not match its 1-page advancement")
  )
})

void test("preserves observed source ids across pages of one collection scan", () => {
  const firstComment = makeSource({
    kind: "pr_comments",
    id: "source:pr_comments:first-page",
    tokens: [1],
  })
  const openComments = makeCollection("pr_comments", [firstComment.id], {
    pageCount: 1,
    lastCursor: null,
    nextCursor: "cursor:pr-comments:101",
    exhausted: false,
  })
  const firstPageSnapshot = makeSnapshot({
    sources: [firstComment],
    collections: [openComments],
  })
  const initial = createReviewProgressManifest(firstPageSnapshot)
  const reviewed = advanceReviewProgress(initial, firstPageSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const secondComment = makeSource({
    kind: "pr_comments",
    id: "source:pr_comments:second-page",
    tokens: [1],
  })
  const replacedInventory = makeCollection("pr_comments", [secondComment.id], {
    pageCount: 2,
    lastCursor: "cursor:pr-comments:101",
    nextCursor: null,
    exhausted: true,
  })
  const secondPageSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [secondComment],
    collections: [replacedInventory],
  })

  assert.throws(
    () =>
      advanceReviewProgress(reviewed, secondPageSnapshot, {
        coveredChunkIds: [secondComment.chunks[0].id],
        collectionPages: { "collection:pr_comments": 1 },
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("observedSourceIds removed prior-page evidence within one scan")
  )
})

void test("preserves expanded required kinds across reconciliation and marker chains", () => {
  const specialSource = makeSource({ kind: "special", id: "source:special:primary" })
  specialSource.collectionId = "collection:special"
  const specialCollection = makeCollection("special", [specialSource.id])
  const initialSnapshot = makeSnapshot({ sources: [specialSource] })
  initialSnapshot.collections.push(specialCollection)
  initialSnapshot.requiredSourceKinds = [...REQUIRED_REVIEW_SOURCE_KINDS, "special"]
  initialSnapshot.requiredCollectionKinds = [...REQUIRED_REVIEW_COLLECTION_KINDS, "special"]
  const initial = createReviewProgressManifest(initialSnapshot)
  const complete = advanceReviewProgress(initial, initialSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const removedRequirementSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
  })
  removedRequirementSnapshot.requiredSourceKinds = [...REQUIRED_REVIEW_SOURCE_KINDS]
  removedRequirementSnapshot.requiredCollectionKinds = [...REQUIRED_REVIEW_COLLECTION_KINDS]
  assert.throws(
    () =>
      advanceReviewProgress(complete, removedRequirementSnapshot, {
        coveredChunkIds: [],
        collectionPages: {},
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("cannot remove required source kind special") &&
      error.message.includes("cannot remove required collection kind special")
  )

  const retainedSnapshot = structuredClone(initialSnapshot)
  retainedSnapshot.recordedAt = "2026-08-10T12:20:00.000Z"
  const retained = advanceReviewProgress(complete, retainedSnapshot, {
    coveredChunkIds: [],
    collectionPages: {},
  })
  const forged = structuredClone(retained)
  forged.requiredSourceKinds = [...REQUIRED_REVIEW_SOURCE_KINDS]
  forged.requiredCollectionKinds = [...REQUIRED_REVIEW_COLLECTION_KINDS]
  forged.sources = forged.sources.filter((source) => source.kind !== "special")
  forged.collections = forged.collections.filter((collection) => collection.kind !== "special")
  const coverage = collectCoverage(forged)
  forged.completedChunks = coverage.completedChunks
  forged.completedSourceIds = coverage.completedSourceIds
  forged.remainingChunkIds = coverage.remainingChunkIds
  forged.inventoryHash = calculateInventoryHash(forged)
  forged.coverageHash = hashReviewProgressValue(coverage.completedChunks)
  forged.status = calculateStatus(forged)
  forged.manifestHash = hashReviewProgressManifest(forged)
  assert.equal(forged.status, "complete")

  assert.throws(
    () => assertReviewProgressChain([initial, complete, forged]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("chain removed required source kind special")
  )
})

void test("limits the unledgered initial collection scan to one page", () => {
  const source = makeSource({ kind: "pr_comments", tokens: [1] })
  const collection = makeCollection("pr_comments", [source.id], { pageCount: 2 })
  assert.throws(
    () =>
      createReviewProgressManifest(makeSnapshot({ sources: [source], collections: [collection] })),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("pass 0 must contain exactly one page")
  )
})

void test("rejects zero-page initial collections with attacker-selected cursors", () => {
  const source = makeSource({ kind: "pr_comments", tokens: [1] })
  const skippedInitialPage = makeCollection("pr_comments", [], {
    pageCount: 0,
    itemCount: 0,
    lastCursor: null,
    nextCursor: "cursor:pr_comments:attacker-selected",
    exhausted: false,
    observedSourceIds: [],
  })

  assert.throws(
    () =>
      createReviewProgressManifest(
        makeSnapshot({ sources: [source], collections: [skippedInitialPage] })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("pass 0 must contain exactly one page")
  )
})

void test("starts every initial collection scan at the beginning", () => {
  const source = makeSource({ kind: "pr_comments", tokens: [1] })
  const skippedPrefix = makeCollection("pr_comments", [source.id], {
    lastCursor: "cursor:pr_comments:later-page",
  })

  assert.throws(
    () =>
      createReviewProgressManifest(
        makeSnapshot({ sources: [source], collections: [skippedPrefix] })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("pass 0 must start at a null cursor")
  )
})

void test("keeps collection ids stable by kind across transitions", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const renamedSnapshot = structuredClone(snapshot)
  renamedSnapshot.recordedAt = "2026-08-10T12:10:00.000Z"
  const renamedCollection = renamedSnapshot.collections.find(
    (collection) => collection.kind === "pr_comments"
  )
  assert.ok(renamedCollection)
  const previousCollectionId = renamedCollection.id
  renamedCollection.id = "collection:pr_comments:renamed"
  for (const source of renamedSnapshot.sources) {
    if (source.collectionId === previousCollectionId) {
      source.collectionId = renamedCollection.id
    }
  }

  assert.throws(
    () =>
      advanceReviewProgress(initial, renamedSnapshot, {
        coveredChunkIds: [],
        collectionPages: {},
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "collection kind pr_comments changed stable id from collection:pr_comments to collection:pr_comments:renamed"
      )
  )

  const complete = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })
  const forgedRename = structuredClone(complete)
  const forgedCollection = forgedRename.collections.find(
    (collection) => collection.kind === "pr_comments"
  )
  assert.ok(forgedCollection)
  forgedCollection.id = "collection:pr_comments:renamed"
  for (const source of forgedRename.sources) {
    if (source.collectionId === previousCollectionId) {
      source.collectionId = forgedCollection.id
    }
  }
  forgedRename.inventoryHash = calculateInventoryHash(forgedRename)
  forgedRename.manifestHash = hashReviewProgressManifest(forgedRename)

  assert.throws(
    () => parseReviewProgressMarkers(makeManifestTranscript([initial, forgedRename])),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "collection kind pr_comments changed stable id from collection:pr_comments to collection:pr_comments:renamed"
      )
  )
})

void test("rejects collection scan ids replayed from earlier in the chain", () => {
  const comment = makeSource({ kind: "pr_comments", tokens: [1] })
  const scanA = makeCollection("pr_comments", [comment.id], {
    scanId: "scan:pr_comments:A",
  })
  const snapshotA = makeSnapshot({ sources: [comment], collections: [scanA] })
  const initial = createReviewProgressManifest(snapshotA)
  const completeA = advanceReviewProgress(initial, snapshotA, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const scanB = makeCollection("pr_comments", [comment.id], {
    scanId: "scan:pr_comments:B",
    snapshotHash: hashReviewProgressValue("scan B"),
  })
  const snapshotB = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [comment],
    collections: [scanB],
  })
  const completeB = advanceReviewProgress(completeA, snapshotB, {
    coveredChunkIds: [],
    collectionPages: { "collection:pr_comments": 1 },
  })
  assert.deepEqual(
    completeB.collectionScanHistory.filter((scanId) => scanId.startsWith("scan:pr_comments:")),
    ["scan:pr_comments:A", "scan:pr_comments:B"]
  )

  const replaySnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:20:00.000Z",
    sources: [comment],
    collections: [scanA],
  })
  assert.throws(
    () =>
      advanceReviewProgress(completeB, replaySnapshot, {
        coveredChunkIds: [],
        collectionPages: { "collection:pr_comments": 1 },
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("reuses historical scanId scan:pr_comments:A")
  )

  const forgedReplay = structuredClone(completeB)
  forgedReplay.pass = 3
  forgedReplay.recordedAt = "2026-08-10T12:20:00.000Z"
  forgedReplay.parentManifestHash = completeB.manifestHash
  forgedReplay.collections = forgedReplay.collections.map((collection) =>
    collection.kind === "pr_comments" ? structuredClone(scanA) : collection
  )
  forgedReplay.collectionScanHistory = forgedReplay.collectionScanHistory.filter(
    (scanId) => scanId !== "scan:pr_comments:B"
  )
  forgedReplay.passes.push({
    number: 3,
    key: forgedReplay.key,
    coveredChunks: [],
    tokenCount: 0,
    collectionPages: { "collection:pr_comments": 1 },
    collectionCursorTransitions: {},
  })
  forgedReplay.inventoryHash = calculateInventoryHash(forgedReplay)
  forgedReplay.status = calculateStatus(forgedReplay)
  forgedReplay.manifestHash = hashReviewProgressManifest(forgedReplay)
  assert.equal(forgedReplay.status, "complete")

  assert.throws(
    () => assertReviewProgressChain([initial, completeA, completeB, forgedReplay]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      (error.message.includes("reuses a prior scanId") ||
        error.message.includes("scanHistory does not match the prior manifest"))
  )
})

void test("binds collection item counts to scanned pages and observed sources", () => {
  const source = makeSource({ kind: "pr_comments", tokens: [1] })
  const overCapacity = makeCollection("pr_comments", [source.id], { itemCount: 101 })
  assert.throws(
    () =>
      createReviewProgressManifest(
        makeSnapshot({ sources: [source], collections: [overCapacity] })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("itemCount exceeds its scanned-page capacity")
  )

  const inventoryMismatch = makeCollection("pr_comments", [source.id], {
    pageCount: 2,
    itemCount: 2,
  })
  assert.throws(
    () =>
      createReviewProgressManifest(
        makeSnapshot({ sources: [source], collections: [inventoryMismatch] })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("itemCount does not match observedSourceIds")
  )
})

void test("routes a finding from an incomplete pass through normal changes requested", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const diffChunk = initial.sources.find((source) => source.kind === "diff").chunks[0]
  const reviewed = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: [diffChunk.id],
    collectionPages: {},
    findings: [
      {
        id: "finding:diff:unsafe-merge",
        chunkId: diffChunk.id,
        summaryHash: hashReviewProgressValue("unsafe merge behavior"),
      },
    ],
  })

  assert.equal(reviewed.status, "changes_requested")
  assert.deepEqual(getReviewProgressAction(reviewed), {
    action: "changes_requested",
    verdict: "changes_requested",
    linearState: "In Review",
    nextOwner: "responder",
    addLabels: ["status:needs-review-response"],
    removeLabels: [],
    mergeAuthorized: false,
  })
  assert.ok(reviewed.remainingChunkIds.length > 0)
})

void test("preserves findings and failures across rehashed marker-chain transitions", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const diffChunk = initial.sources.find((source) => source.kind === "diff").chunks[0]
  const findingPass = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
    findings: [
      {
        id: "finding:diff:durable",
        chunkId: diffChunk.id,
        summaryHash: hashReviewProgressValue("durable finding"),
      },
    ],
  })
  const retainedFinding = advanceReviewProgress(
    findingPass,
    { ...snapshot, recordedAt: "2026-08-10T12:10:00.000Z" },
    { coveredChunkIds: [], collectionPages: {} }
  )
  const droppedFinding = structuredClone(retainedFinding)
  droppedFinding.findings = []
  droppedFinding.status = "complete"
  droppedFinding.manifestHash = hashReviewProgressManifest(droppedFinding)
  const findingTranscript = makeManifestTranscript([initial, findingPass, droppedFinding])
  assert.throws(
    () => parseReviewProgressMarkers(findingTranscript),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "finding finding:diff:durable was removed without invalidation lineage"
      )
  )

  const resolvedFinding = advanceReviewProgress(
    findingPass,
    { ...snapshot, recordedAt: "2026-08-10T12:10:00.000Z" },
    {
      coveredChunkIds: [],
      collectionPages: {},
      resolvedFindingIds: ["finding:diff:durable"],
    }
  )
  assert.doesNotThrow(() =>
    parseReviewProgressMarkers(makeManifestTranscript([initial, findingPass, resolvedFinding]))
  )

  const changedDiff = makeSource({ kind: "diff", version: "v2" })
  const changedSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [changedDiff],
  })
  const invalidatedFinding = advanceReviewProgress(findingPass, changedSnapshot, {
    coveredChunkIds: [changedDiff.chunks[0].id],
    collectionPages: {},
  })
  assert.deepEqual(invalidatedFinding.lineage.invalidatedFindingIds, ["finding:diff:durable"])
  assert.doesNotThrow(() =>
    parseReviewProgressMarkers(makeManifestTranscript([initial, findingPass, invalidatedFinding]))
  )

  const failureInitial = createReviewProgressManifest(snapshot)
  const failurePass = advanceReviewProgress(failureInitial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(failureInitial),
    collectionPages: {},
    failures: [
      {
        id: "failure:checks:durable",
        sourceId: "source:checks:primary",
        code: "unreadable",
        evidenceHash: hashReviewProgressValue("durable failure"),
      },
    ],
  })
  const retainedFailure = advanceReviewProgress(
    failurePass,
    { ...snapshot, recordedAt: "2026-08-10T12:10:00.000Z" },
    { coveredChunkIds: [], collectionPages: {} }
  )
  const droppedFailure = structuredClone(retainedFailure)
  droppedFailure.failures = []
  droppedFailure.status = "complete"
  droppedFailure.manifestHash = hashReviewProgressManifest(droppedFailure)
  const failureTranscript = makeManifestTranscript([failureInitial, failurePass, droppedFailure])
  assert.throws(
    () => parseReviewProgressMarkers(failureTranscript),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("failure failure:checks:durable was removed from the marker chain")
  )
})

void test("rejects collection-source removal before replacement-scan exhaustion", () => {
  const oldComment = makeSource({
    kind: "pr_comments",
    id: "source:pr_comments:old",
    tokens: [1],
  })
  const initialSnapshot = makeSnapshot({ sources: [oldComment] })
  const initial = createReviewProgressManifest(initialSnapshot)
  const complete = advanceReviewProgress(initial, initialSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const replacementComment = makeSource({
    kind: "pr_comments",
    id: "source:pr_comments:replacement",
    tokens: [1],
  })
  const replacementCollection = makeCollection("pr_comments", [replacementComment.id], {
    scanId: "scan:pr_comments:replacement",
    snapshotHash: hashReviewProgressValue("replacement comments"),
  })
  const replacementSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [replacementComment],
    collections: [replacementCollection],
  })
  const exhaustedReplacement = advanceReviewProgress(complete, replacementSnapshot, {
    coveredChunkIds: [replacementComment.chunks[0].id],
    collectionPages: { "collection:pr_comments": 1 },
  })
  assert.ok(exhaustedReplacement.lineage.removedSourceIds.includes(oldComment.id))

  const forgedOpenReplacement = structuredClone(exhaustedReplacement)
  const forgedCollection = forgedOpenReplacement.collections.find(
    (collection) => collection.id === "collection:pr_comments"
  )
  assert.ok(forgedCollection)
  forgedCollection.exhausted = false
  forgedCollection.nextCursor = "cursor:pr-comments:next"
  forgedOpenReplacement.inventoryHash = calculateInventoryHash(forgedOpenReplacement)
  forgedOpenReplacement.status = calculateStatus(forgedOpenReplacement)
  forgedOpenReplacement.manifestHash = hashReviewProgressManifest(forgedOpenReplacement)

  const transcript = makeManifestTranscript([initial, complete, forgedOpenReplacement])
  assert.throws(
    () => parseReviewProgressMarkers(transcript),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        `source ${oldComment.id} was removed before collection collection:pr_comments was exhausted`
      )
  )
})

void test("rejects a snapshot that omits a previously open collection", () => {
  const optionalEvent = makeSource({
    kind: "timeline_events",
    id: "source:timeline_events:primary",
    tokens: [1],
  })
  optionalEvent.collectionId = "collection:timeline_events"
  const openOptionalCollection = makeCollection("timeline_events", [optionalEvent.id], {
    pageCount: 1,
    lastCursor: null,
    nextCursor: "cursor:timeline-events:101",
    exhausted: false,
  })
  const initialSnapshot = makeSnapshot({ sources: [optionalEvent] })
  initialSnapshot.collections.push(openOptionalCollection)
  const initial = createReviewProgressManifest(initialSnapshot)

  const omittedCollectionSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
  })
  assert.throws(
    () =>
      advanceReviewProgress(initial, omittedCollectionSnapshot, {
        coveredChunkIds: [],
        collectionPages: {},
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("snapshot omitted open collection collection:timeline_events")
  )
})

void test("rejects historical coverage replay after a chunk hash changes and reverts", () => {
  const initialSnapshot = makeSnapshot()
  const initial = createReviewProgressManifest(initialSnapshot)
  const firstCoverage = advanceReviewProgress(initial, initialSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const changedDiff = makeSource({ kind: "diff", version: "v2" })
  const changedSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [changedDiff],
  })
  const changedCoverage = advanceReviewProgress(firstCoverage, changedSnapshot, {
    coveredChunkIds: [changedDiff.chunks[0].id],
    collectionPages: {},
  })

  const revertedSnapshot = makeSnapshot({ recordedAt: "2026-08-10T12:20:00.000Z" })
  const reverted = advanceReviewProgress(changedCoverage, revertedSnapshot, {
    coveredChunkIds: [],
    collectionPages: {},
  })
  assert.equal(reverted.status, "in_progress")

  const forged = structuredClone(reverted)
  const revertedChunk = forged.sources.find((source) => source.kind === "diff").chunks[0]
  revertedChunk.coveredAtPass = 1
  revertedChunk.coveredContentHash = revertedChunk.contentHash
  const coverage = collectCoverage(forged)
  forged.completedChunks = coverage.completedChunks
  forged.completedSourceIds = coverage.completedSourceIds
  forged.remainingChunkIds = coverage.remainingChunkIds
  forged.coverageHash = hashReviewProgressValue(coverage.completedChunks)
  forged.status = calculateStatus(forged)
  forged.manifestHash = hashReviewProgressManifest(forged)
  assert.equal(forged.status, "complete")

  assert.throws(
    () => assertReviewProgressChain([initial, firstCoverage, changedCoverage, forged]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "restored coverage without immediate-predecessor or current-pass proof"
      )
  )
})

void test("invalidates coverage when the whole-source hash changes with stable chunks", () => {
  const initialSnapshot = makeSnapshot()
  const initial = createReviewProgressManifest(initialSnapshot)
  const firstCoverage = advanceReviewProgress(initial, initialSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const changedDiff = structuredClone(
    initialSnapshot.sources.find((source) => source.kind === "diff")
  )
  assert.ok(changedDiff)
  changedDiff.contentHash = hashReviewProgressValue("changed whole-source content")
  const changedSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [changedDiff],
  })
  const invalidated = advanceReviewProgress(firstCoverage, changedSnapshot, {
    coveredChunkIds: [],
    collectionPages: {},
  })
  const invalidatedChunk = invalidated.sources.find((source) => source.kind === "diff").chunks[0]
  assert.equal(invalidated.status, "in_progress")
  assert.equal(invalidatedChunk.coveredAtPass, null)
  assert.ok(invalidated.lineage.invalidatedChunkIds.includes(invalidatedChunk.id))
  assert.ok(!invalidated.lineage.reusedChunkIds.includes(invalidatedChunk.id))

  const forged = structuredClone(invalidated)
  const forgedChunk = forged.sources.find((source) => source.kind === "diff").chunks[0]
  forgedChunk.coveredAtPass = 1
  forgedChunk.coveredContentHash = forgedChunk.contentHash
  const coverage = collectCoverage(forged)
  forged.completedChunks = coverage.completedChunks
  forged.completedSourceIds = coverage.completedSourceIds
  forged.remainingChunkIds = coverage.remainingChunkIds
  forged.coverageHash = hashReviewProgressValue(coverage.completedChunks)
  forged.status = calculateStatus(forged)
  forged.manifestHash = hashReviewProgressManifest(forged)

  assert.throws(
    () => assertReviewProgressChain([initial, firstCoverage, forged]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "restored coverage without immediate-predecessor or current-pass proof"
      )
  )
})

void test("permits current-pass re-review after a chunk hash reappears", () => {
  const initialSnapshot = makeSnapshot()
  const initial = createReviewProgressManifest(initialSnapshot)
  const firstCoverage = advanceReviewProgress(initial, initialSnapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })

  const changedDiff = makeSource({ kind: "diff", version: "v2" })
  const changedSnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:10:00.000Z",
    sources: [changedDiff],
  })
  const changedCoverage = advanceReviewProgress(firstCoverage, changedSnapshot, {
    coveredChunkIds: [changedDiff.chunks[0].id],
    collectionPages: {},
  })

  const revertedSnapshot = makeSnapshot({ recordedAt: "2026-08-10T12:20:00.000Z" })
  const revertedChunk = revertedSnapshot.sources.find((source) => source.kind === "diff").chunks[0]
  const rereviewed = advanceReviewProgress(changedCoverage, revertedSnapshot, {
    coveredChunkIds: [revertedChunk.id],
    collectionPages: {},
  })

  assert.equal(rereviewed.status, "complete")
  assert.equal(
    rereviewed.sources.find((source) => source.kind === "diff").chunks[0].coveredAtPass,
    3
  )
  assert.doesNotThrow(() =>
    assertReviewProgressChain([initial, firstCoverage, changedCoverage, rereviewed])
  )
})

void test("matches pass-ledger token counts to current covered chunks", () => {
  const snapshot = makeSnapshot({ diffTokens: Array.from({ length: 13 }, () => 10_000) })
  const initial = createReviewProgressManifest(snapshot)
  const forged = structuredClone(initial)
  for (const source of forged.sources) {
    for (const chunk of source.chunks) {
      chunk.coveredAtPass = 1
      chunk.coveredContentHash = chunk.contentHash
    }
  }
  forged.pass = 1
  forged.recordedAt = "2026-08-10T12:10:00.000Z"
  forged.parentManifestHash = initial.manifestHash
  forged.passes = [
    {
      number: 1,
      key: forged.key,
      coveredChunks: forged.sources.flatMap((source) =>
        source.chunks.map((chunk) => ({
          id: chunk.id,
          contentHash: chunk.contentHash,
          tokens: 0,
        }))
      ),
      tokenCount: 0,
      collectionPages: {},
      collectionCursorTransitions: {},
    },
  ]
  const coverage = collectCoverage(forged)
  forged.completedChunks = coverage.completedChunks
  forged.completedSourceIds = coverage.completedSourceIds
  forged.remainingChunkIds = coverage.remainingChunkIds
  forged.coverageHash = hashReviewProgressValue(coverage.completedChunks)
  forged.status = calculateStatus(forged)
  forged.manifestHash = hashReviewProgressManifest(forged)

  assert.throws(
    () => assertReviewProgressChain([initial, forged]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("coverage has no matching pass-ledger entry")
  )
})

void test("derives every chunk token count from its normalized-content span", () => {
  const source = makeSource({ kind: "diff", tokens: [2] })
  source.chunks[0].tokens = 0

  assert.throws(
    () => createReviewProgressManifest(makeSnapshot({ sources: [source] })),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("token count does not match its normalized-content span")
  )
})

void test("fails closed for unreadable evidence but rejects size as a blocker code", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const blocked = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: [],
    collectionPages: {},
    failures: [
      {
        id: "failure:checks:unreadable",
        sourceId: "source:checks:primary",
        code: "unreadable",
        evidenceHash: hashReviewProgressValue("provider returned invalid bytes"),
      },
    ],
  })

  assert.equal(blocked.status, "blocked")
  assert.deepEqual(getReviewProgressAction(blocked), {
    action: "ticket_blocker",
    verdict: "blocked",
    linearState: "Needs Human Assistance",
    nextOwner: "recovery-operator",
    addLabels: ["status:needs-human"],
    removeLabels: ["status:needs-review-response"],
    mergeAuthorized: false,
  })
  assert.throws(
    () =>
      advanceReviewProgress(initial, snapshot, {
        coveredChunkIds: [],
        collectionPages: {},
        failures: [
          {
            id: "failure:diff:large",
            sourceId: "source:diff:primary",
            code: "size",
            evidenceHash: hashReviewProgressValue("130000 tokens"),
          },
        ],
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("unsupported code size")
  )
})

void test("requires fresh source coverage before resolving an input failure", () => {
  const checksSource = makeSource({ kind: "checks", tokens: [1, 1] })
  const snapshot = makeSnapshot({ sources: [checksSource] })
  const initial = createReviewProgressManifest(snapshot)
  const failureId = "failure:checks:retry"
  const failurePass = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
    failures: [
      {
        id: failureId,
        sourceId: "source:checks:primary",
        code: "unreadable",
        evidenceHash: hashReviewProgressValue("checks response was unreadable"),
      },
    ],
  })
  const retrySnapshot = { ...snapshot, recordedAt: "2026-08-10T12:10:00.000Z" }

  assert.throws(
    () =>
      advanceReviewProgress(failurePass, retrySnapshot, {
        coveredChunkIds: [],
        collectionPages: {},
        resolvedFailureIds: [failureId],
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("resolved without full current-pass coverage for source")
  )

  const checksChunks = failurePass.sources.find((source) => source.kind === "checks").chunks
  assert.throws(
    () =>
      advanceReviewProgress(failurePass, retrySnapshot, {
        coveredChunkIds: [checksChunks[0].id],
        collectionPages: {},
        resolvedFailureIds: [failureId],
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("resolved without full current-pass coverage for source")
  )

  const recovered = advanceReviewProgress(failurePass, retrySnapshot, {
    coveredChunkIds: checksChunks.map((chunk) => chunk.id),
    collectionPages: {},
    resolvedFailureIds: [failureId],
  })
  assert.equal(recovered.status, "complete")
  assert.doesNotThrow(() => assertReviewProgressChain([initial, failurePass, recovered]))

  const forged = structuredClone(recovered)
  forged.passes.at(-1).coveredChunks = forged.passes.at(-1).coveredChunks.slice(1)
  forged.passes.at(-1).tokenCount = forged.passes
    .at(-1)
    .coveredChunks.reduce((total, chunk) => total + chunk.tokens, 0)
  const forgedChecksChunk = forged.sources.find((source) => source.kind === "checks").chunks[0]
  const priorChecksChunk = failurePass.sources.find((source) => source.kind === "checks").chunks[0]
  forgedChecksChunk.coveredAtPass = priorChecksChunk.coveredAtPass
  forgedChecksChunk.coveredContentHash = priorChecksChunk.coveredContentHash
  forged.lineage.reusedChunkIds = [...forged.lineage.reusedChunkIds, forgedChecksChunk.id].sort(
    (left, right) => left.localeCompare(right)
  )
  const coverage = collectCoverage(forged)
  forged.completedChunks = coverage.completedChunks
  forged.completedSourceIds = coverage.completedSourceIds
  forged.remainingChunkIds = coverage.remainingChunkIds
  forged.coverageHash = hashReviewProgressValue(coverage.completedChunks)
  forged.status = calculateStatus(forged)
  forged.manifestHash = hashReviewProgressManifest(forged)

  assert.throws(
    () => assertReviewProgressChain([initial, failurePass, forged]),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("resolved without full current-pass coverage for source")
  )
})

void test("accepts collection-failure recovery only with actual scan advancement", () => {
  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const failureId = "failure:checks-collection:retry"
  const failurePass = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
    failures: [
      {
        id: failureId,
        sourceId: "collection:checks",
        code: "collection_error",
        evidenceHash: hashReviewProgressValue("checks collection request failed"),
      },
    ],
  })

  assert.throws(
    () =>
      advanceReviewProgress(
        failurePass,
        { ...snapshot, recordedAt: "2026-08-10T12:10:00.000Z" },
        {
          coveredChunkIds: [],
          collectionPages: {},
          resolvedFailureIds: [failureId],
        }
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes(
        "resolved without current-pass source coverage or collection advancement"
      )
  )

  const checksSource = snapshot.sources.find((source) => source.kind === "checks")
  const freshChecksCollection = makeCollection("checks", [checksSource.id], {
    scanId: "scan:checks:retry",
    snapshotHash: hashReviewProgressValue("checks retry scan"),
  })
  const retrySnapshot = makeSnapshot({
    recordedAt: "2026-08-10T12:20:00.000Z",
    collections: [freshChecksCollection],
  })
  const recovered = advanceReviewProgress(failurePass, retrySnapshot, {
    coveredChunkIds: [],
    collectionPages: { "collection:checks": 1 },
    resolvedFailureIds: [failureId],
  })

  assert.equal(recovered.status, "complete")
  assert.equal(recovered.failures.find((failure) => failure.id === failureId).status, "resolved")
})

void test("rejects duplicate, missing, and stale chunk coverage", () => {
  assert.throws(
    () =>
      createReviewProgressManifest({
        ...makeSnapshot(),
        requiredSourceKinds: ["diff"],
      }),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("requiredSourceKinds cannot omit changed_files")
  )

  const duplicateSource = makeSource({ kind: "diff" })
  const duplicateSnapshot = makeSnapshot({ sources: [duplicateSource] })
  duplicateSnapshot.sources.push(structuredClone(duplicateSource))
  assert.throws(
    () => createReviewProgressManifest(duplicateSnapshot),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("duplicate source id")
  )

  const gapSource = makeSource({ kind: "diff" })
  gapSource.chunks[0].start = 1
  const gapSnapshot = makeSnapshot({ sources: [gapSource] })
  assert.throws(
    () => createReviewProgressManifest(gapSnapshot),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("source-position gap or overlap")
  )

  const snapshot = makeSnapshot()
  const initial = createReviewProgressManifest(snapshot)
  const complete = advanceReviewProgress(initial, snapshot, {
    coveredChunkIds: allRemainingChunkIds(initial),
    collectionPages: {},
  })
  const stale = structuredClone(complete)
  const staleChunk = stale.sources.find((source) => source.kind === "diff").chunks[0]
  staleChunk.contentHash = hashReviewProgressValue("changed without invalidation")
  stale.manifestHash = hashReviewProgressManifest(stale)
  const staleFailures = validateReviewProgressManifest(stale)
  assert.ok(staleFailures.some((failure) => failure.includes("stale coverage")))

  const missing = structuredClone(complete)
  missing.completedChunks = missing.completedChunks.slice(1)
  missing.manifestHash = hashReviewProgressManifest(missing)
  assert.ok(
    validateReviewProgressManifest(missing).includes(
      "completedChunks does not match current hashed coverage"
    )
  )
})

void test("rejects malformed, truncated, or duplicated marker chains", () => {
  const initial = createReviewProgressManifest(makeSnapshot())
  const marker = serializeReviewProgressMarker(initial)

  assert.throws(
    () => parseReviewProgressMarkers(makeCommentTranscript([marker, marker])),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("duplicate review-progress manifest")
  )
  assert.throws(
    () =>
      parseReviewProgressMarkers(
        makeCommentTranscript(['<!-- codex-review-progress\n{"schemaVersion":1}'])
      ),
    (error) => error instanceof ReviewProgressValidationError && error.message.includes("truncated")
  )
  assert.throws(
    () =>
      parseReviewProgressMarkers(
        makeCommentTranscript(["<!-- codex-review-progress\nnot-json\n-->"])
      ),
    (error) =>
      error instanceof ReviewProgressValidationError && error.message.includes("invalid JSON")
  )
})

void test("requires trusted independent provenance for every progress marker", () => {
  const marker = serializeReviewProgressMarker(createReviewProgressManifest(makeSnapshot()))

  assert.equal(parseReviewProgressMarkers(makeCommentTranscript([marker])).length, 1)
  assert.equal(
    parseReviewProgressMarkers(
      makeCommentTranscript([marker], { author: "chatgpt-codex-connector[bot]" })
    ).length,
    1
  )
  assert.throws(
    () =>
      parseReviewProgressMarkers(
        makeCommentTranscript([marker], { author: "untrusted-contributor" })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("is not a trusted independent reviewer")
  )
  assert.throws(
    () =>
      parseReviewProgressMarkers(
        makeCommentTranscript([marker], {
          author: trustedReviewAuthor,
          pullRequestAuthor: trustedReviewAuthor.toUpperCase(),
        })
      ),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("is not a trusted independent reviewer")
  )
  assert.throws(
    () => parseReviewProgressMarkers(marker),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("structured GitHub comment transcript")
  )
})

void test("serializes stable identifiers containing double hyphens without breaking the marker", () => {
  const specialContract = makeSource({
    kind: "contracts",
    id: "source:contracts:alpha--beta",
    tokens: [0],
  })
  const initial = createReviewProgressManifest(makeSnapshot({ sources: [specialContract] }))
  const marker = serializeReviewProgressMarker(initial)

  assert.ok(marker.includes("\\u002d\\u002d"))
  assert.equal(
    parseReviewProgressMarkers(makeCommentTranscript([marker]))[0].sources.find(
      (source) => source.kind === "contracts"
    ).id,
    specialContract.id
  )
})

void test("segments large manifests within GitHub's comment limit", () => {
  const changedFiles = Array.from({ length: 100 }, (_, index) =>
    makeSource({
      kind: "changed_files",
      id: `file:path:packages/example-${String(index).padStart(3, "0")}/implementation.ts`,
      tokens: [1],
      version: `file-${String(index)}`,
    })
  )
  const changedFileCollection = makeCollection(
    "changed_files",
    changedFiles.map((source) => source.id)
  )
  const largeSnapshot = makeSnapshot()
  largeSnapshot.sources = [
    ...largeSnapshot.sources.filter((source) => source.kind !== "changed_files"),
    ...changedFiles,
  ]
  largeSnapshot.collections = largeSnapshot.collections.map((collection) =>
    collection.kind === "changed_files" ? changedFileCollection : collection
  )
  const manifest = createReviewProgressManifest(largeSnapshot)
  const markers = serializeReviewProgressMarkers(manifest)

  assert.ok(markers.length > 1)
  assert.ok(markers.every((marker) => marker.length <= REVIEW_PROGRESS_COMMENT_CHAR_LIMIT))
  const parsed = parseReviewProgressMarkers(makeCommentTranscript(markers))
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].manifestHash, manifest.manifestHash)

  assert.throws(
    () => parseReviewProgressMarkers(makeCommentTranscript(markers.slice(0, -1))),
    (error) =>
      error instanceof ReviewProgressValidationError && error.message.includes("is truncated")
  )
  assert.throws(
    () => parseReviewProgressMarkers(makeCommentTranscript([...markers].reverse())),
    (error) =>
      error instanceof ReviewProgressValidationError &&
      error.message.includes("must start with part 1")
  )
})

void test("fetches authenticated GitHub state for the read-only completion gate", () => {
  const github = createGitHubCliStub()
  try {
    const snapshot = makeSnapshot()
    const initial = createReviewProgressManifest(snapshot)
    const complete = advanceReviewProgress(initial, snapshot, {
      coveredChunkIds: allRemainingChunkIds(initial),
      collectionPages: {},
    })
    const completeTranscript = makeCommentTranscript(
      [initial, complete].map((manifest) => serializeReviewProgressMarker(manifest))
    )
    const success = spawnSync(
      process.execPath,
      [
        "scripts/review-progress-cli.mjs",
        "--require-complete",
        "--repo",
        repository,
        "--pr",
        "240",
      ],
      { cwd: process.cwd(), encoding: "utf8", env: github.envFor(completeTranscript) }
    )

    assert.equal(success.status, 0, success.stderr)
    /** @type {unknown} */
    const report = JSON.parse(success.stdout)
    assert.ok(isPlainObject(report))
    assert.equal(report.ok, true)
    assert.equal(report.status, "complete")
    assert.ok(isPlainObject(report.action))
    assert.equal(report.action.mergeAuthorized, false)

    const markerBodies = [initial, complete].map((manifest) =>
      serializeReviewProgressMarker(manifest)
    )
    const changedProviderTranscripts = [
      makeCommentTranscript([...markerBodies, "new non-marker conversation comment"]),
      makeCommentTranscript(markerBodies, {
        github: {
          files: [
            {
              sha: "file-sha",
              filename: "scripts/new-file.mjs",
              status: "added",
              additions: 1,
              deletions: 0,
              changes: 1,
              patch: "+new",
            },
          ],
        },
      }),
      makeCommentTranscript(markerBodies, {
        github: {
          reviews: [
            {
              id: 1,
              node_id: "review:1",
              user: { login: "reviewer" },
              state: "COMMENTED",
              body: "new review",
              commit_id: headSha,
              submitted_at: "2026-08-10T12:30:00.000Z",
            },
          ],
        },
      }),
      makeCommentTranscript(markerBodies, {
        github: {
          reviewThreads: [
            {
              id: "thread:1",
              isResolved: false,
              isOutdated: false,
              path: "scripts/review-progress.mjs",
              line: 1,
              startLine: null,
              diffSide: "RIGHT",
              comments: { nodes: [], pageInfo: { hasNextPage: false } },
            },
          ],
        },
      }),
      makeCommentTranscript(markerBodies, {
        github: {
          checkRuns: [
            {
              id: 1,
              name: "new-check",
              status: "completed",
              conclusion: "success",
              app: { slug: "github-actions" },
            },
          ],
        },
      }),
    ]
    for (const changedProviderTranscript of changedProviderTranscripts) {
      const staleProviderState = spawnSync(
        process.execPath,
        [
          "scripts/review-progress-cli.mjs",
          "--require-complete",
          "--repo",
          repository,
          "--pr",
          "240",
        ],
        {
          cwd: process.cwd(),
          env: github.envFor(changedProviderTranscript),
          encoding: "utf8",
        }
      )
      assert.equal(staleProviderState.status, 1)
      assert.match(staleProviderState.stderr, /provider snapshots do not match/u)
    }

    const staleKey = spawnSync(
      process.execPath,
      [
        "scripts/review-progress-cli.mjs",
        "--require-complete",
        "--repo",
        repository,
        "--pr",
        "240",
      ],
      {
        cwd: process.cwd(),
        env: github.envFor(
          makeCommentTranscript(
            [initial, complete].map((manifest) => serializeReviewProgressMarker(manifest)),
            { base: nextBaseSha, head: nextHeadSha }
          )
        ),
        encoding: "utf8",
      }
    )
    assert.equal(staleKey.status, 1)
    assert.match(staleKey.stderr, /does not match current base\/head/u)

    const incomplete = spawnSync(
      process.execPath,
      [
        "scripts/review-progress-cli.mjs",
        "--require-complete",
        "--repo",
        repository,
        "--pr",
        "240",
      ],
      {
        cwd: process.cwd(),
        env: github.envFor(makeCommentTranscript([serializeReviewProgressMarker(initial)])),
        encoding: "utf8",
      }
    )
    assert.equal(incomplete.status, 1)
    /** @type {unknown} */
    const incompleteReport = JSON.parse(incomplete.stderr)
    assert.ok(isPlainObject(incompleteReport))
    assert.equal(incompleteReport.ok, false)

    const forgedTranscript = spawnSync(
      process.execPath,
      [
        "scripts/review-progress-cli.mjs",
        "--require-complete",
        "--repo",
        repository,
        "--pr",
        "240",
      ],
      {
        cwd: process.cwd(),
        input: JSON.stringify(completeTranscript),
        env: github.envFor(makeCommentTranscript([])),
        encoding: "utf8",
      }
    )
    assert.equal(forgedTranscript.status, 1)
    assert.match(forgedTranscript.stderr, /no codex-review-progress marker was found/u)
  } finally {
    github.cleanup()
  }
})

void test("authenticates GitHub state before creating or advancing markers", () => {
  const github = createGitHubCliStub()
  try {
    const snapshot = makeSnapshot()
    const emptyTranscript = makeCommentTranscript([])
    const initialRequest = {
      parentManifestHash: null,
      snapshot,
    }
    const firstCreate = spawnSync(process.execPath, ["scripts/review-progress-advance-cli.mjs"], {
      cwd: process.cwd(),
      input: JSON.stringify(initialRequest),
      encoding: "utf8",
      env: github.envFor(emptyTranscript),
    })
    const repeatedCreate = spawnSync(
      process.execPath,
      ["scripts/review-progress-advance-cli.mjs"],
      {
        cwd: process.cwd(),
        input: JSON.stringify(initialRequest),
        encoding: "utf8",
        env: github.envFor(emptyTranscript),
      }
    )
    assert.equal(firstCreate.status, 0, firstCreate.stderr)
    assert.equal(repeatedCreate.status, 0, repeatedCreate.stderr)
    const created = parseObjectJson(firstCreate.stdout)
    const repeated = parseObjectJson(repeatedCreate.stdout)
    assert.equal(typeof created.manifestHash, "string")
    assert.equal(typeof created.marker, "string")
    assert.equal(typeof repeated.manifestHash, "string")
    assert.equal(typeof repeated.marker, "string")
    assert.equal(created.manifestHash, repeated.manifestHash)
    assert.equal(created.marker, repeated.marker)
    assert.equal(created.alreadyPresent, false)

    const initial = createReviewProgressManifest(snapshot)
    const initialTranscript = makeCommentTranscript([created.marker])
    const advanceRequest = {
      parentManifestHash: created.manifestHash,
      snapshot,
      pass: {
        coveredChunkIds: allRemainingChunkIds(initial),
        collectionPages: {},
      },
    }
    const firstAdvance = spawnSync(process.execPath, ["scripts/review-progress-advance-cli.mjs"], {
      cwd: process.cwd(),
      input: JSON.stringify(advanceRequest),
      encoding: "utf8",
      env: github.envFor(initialTranscript),
    })
    assert.equal(firstAdvance.status, 0, firstAdvance.stderr)
    const advanced = parseObjectJson(firstAdvance.stdout)
    assert.equal(typeof advanced.manifestHash, "string")
    assert.equal(typeof advanced.marker, "string")
    assert.equal(advanced.status, "complete")
    assert.equal(advanced.alreadyPresent, false)

    const replay = spawnSync(process.execPath, ["scripts/review-progress-advance-cli.mjs"], {
      cwd: process.cwd(),
      input: JSON.stringify(advanceRequest),
      encoding: "utf8",
      env: github.envFor(makeCommentTranscript([created.marker, advanced.marker])),
    })
    assert.equal(replay.status, 0, replay.stderr)
    const replayed = parseObjectJson(replay.stdout)
    assert.equal(replayed.alreadyPresent, true)
    assert.equal(replayed.manifestHash, advanced.manifestHash)
    assert.equal(replayed.marker, advanced.marker)

    const changedHeadSnapshot = makeSnapshot({
      recordedAt: "2026-08-10T12:30:00.000Z",
      base: nextBaseSha,
      head: nextHeadSha,
    })
    changedHeadSnapshot.collections = makeFreshCollections(changedHeadSnapshot, "cli-head-v2")
    const changedHeadRequest = {
      parentManifestHash: advanced.manifestHash,
      snapshot: changedHeadSnapshot,
      pass: {
        coveredChunkIds: [],
        collectionPages: pageLedger(changedHeadSnapshot.collections),
      },
    }
    const changedHeadAdvance = spawnSync(
      process.execPath,
      ["scripts/review-progress-advance-cli.mjs"],
      {
        cwd: process.cwd(),
        input: JSON.stringify(changedHeadRequest),
        encoding: "utf8",
        env: github.envFor(
          makeCommentTranscript([created.marker, advanced.marker], {
            base: nextBaseSha,
            head: nextHeadSha,
          })
        ),
      }
    )
    assert.equal(changedHeadAdvance.status, 0, changedHeadAdvance.stderr)
    const changedHeadAdvanced = parseObjectJson(changedHeadAdvance.stdout)
    assert.equal(changedHeadAdvanced.key, `${nextBaseSha}:${nextHeadSha}`)

    const callerSuppliedTranscript = spawnSync(
      process.execPath,
      ["scripts/review-progress-advance-cli.mjs"],
      {
        cwd: process.cwd(),
        input: JSON.stringify({ ...initialRequest, transcript: initialTranscript }),
        encoding: "utf8",
        env: github.envFor(emptyTranscript),
      }
    )
    assert.equal(callerSuppliedTranscript.status, 1)
    assert.match(callerSuppliedTranscript.stderr, /cannot include caller-supplied transcript/u)
  } finally {
    github.cleanup()
  }
})
