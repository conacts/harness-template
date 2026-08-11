import {
  AUTHENTICATED_GITHUB_COLLECTION_KINDS,
  REQUIRED_REVIEW_COLLECTION_KINDS,
  REQUIRED_REVIEW_SOURCE_KINDS,
  REVIEW_COLLECTION_PAGE_SIZE,
  REVIEW_COLLECTION_PASS_PAGE_BUDGET,
  REVIEW_PASS_ITEM_TOKEN_BUDGET,
  REVIEW_PASS_TOTAL_TOKEN_BUDGET,
  REVIEW_PROGRESS_SCHEMA_VERSION,
  ReviewProgressValidationError,
  allowedFailureCodes,
  calculateReviewProgressChunkTokenCount,
  calculateInventoryHash,
  calculateStatus,
  collectCoverage,
  collectReviewProgressIncompleteReasons,
  hashReviewProgressManifest,
  hashReviewProgressValue,
  isPlainObject,
  linearIssuePattern,
  repositoryPattern,
  sha1Pattern,
  sha256Pattern,
} from "./review-progress-shared.mjs"

/** @typedef {import("./review-progress-types.d.ts").ReviewProgressManifest} ReviewProgressManifest */

/**
 * @param {unknown} value
 * @param {string} field
 * @param {string[]} failures
 * @returns {Record<string, unknown>[]}
 */
function objectArray(value, field, failures) {
  if (!Array.isArray(value)) {
    failures.push(`${field} must be an array`)
    return []
  }

  /** @type {Record<string, unknown>[]} */
  const objects = []
  for (const entry of value) {
    if (isPlainObject(entry)) {
      objects.push(entry)
    } else {
      failures.push(`${field} must contain only objects`)
    }
  }
  return objects
}

/**
 * @param {unknown} value
 * @param {string} field
 * @param {string[]} failures
 * @returns {string[]}
 */
function stringArray(value, field, failures) {
  if (!Array.isArray(value)) {
    failures.push(`${field} must be an array`)
    return []
  }

  /** @type {string[]} */
  const strings = []
  for (const entry of value) {
    if (typeof entry === "string") {
      strings.push(entry)
    } else {
      failures.push(`${field} must contain only strings`)
    }
  }
  return strings
}

/**
 * This structural predicate is intentionally paired with the detailed
 * validation above. It gives type-aware callers a safe narrowing only after
 * every field-level invariant has been checked.
 *
 * @param {unknown} value
 * @returns {value is ReviewProgressManifest}
 */
function hasManifestContainerShape(value) {
  return (
    isPlainObject(value) &&
    typeof value.repository === "string" &&
    typeof value.linearIssue === "string" &&
    typeof value.pullRequest === "number" &&
    typeof value.baseSha === "string" &&
    typeof value.headSha === "string" &&
    typeof value.key === "string" &&
    typeof value.pass === "number" &&
    typeof value.recordedAt === "string" &&
    Array.isArray(value.requiredSourceKinds) &&
    Array.isArray(value.requiredCollectionKinds) &&
    isPlainObject(value.providerSnapshotHashes) &&
    Array.isArray(value.sources) &&
    Array.isArray(value.collections) &&
    Array.isArray(value.collectionScanHistory) &&
    Array.isArray(value.passes) &&
    Array.isArray(value.findings) &&
    Array.isArray(value.failures) &&
    isPlainObject(value.lineage) &&
    Array.isArray(value.completedChunks) &&
    Array.isArray(value.completedSourceIds) &&
    Array.isArray(value.remainingChunkIds) &&
    typeof value.inventoryHash === "string" &&
    typeof value.coverageHash === "string" &&
    typeof value.status === "string" &&
    typeof value.manifestHash === "string"
  )
}

/** @param {unknown} manifest */
export function validateReviewProgressManifest(manifest) {
  /** @type {string[]} */
  const failures = []
  if (!isPlainObject(manifest)) {
    return ["manifest must be an object"]
  }

  if (manifest.schemaVersion !== REVIEW_PROGRESS_SCHEMA_VERSION) {
    failures.push(`schemaVersion must equal ${REVIEW_PROGRESS_SCHEMA_VERSION}`)
  }
  if (typeof manifest.repository !== "string" || !repositoryPattern.test(manifest.repository)) {
    failures.push("repository must be a normalized lowercase owner/name")
  }
  if (typeof manifest.linearIssue !== "string" || !linearIssuePattern.test(manifest.linearIssue)) {
    failures.push("linearIssue must be a HAR issue identifier")
  }
  if (!Number.isInteger(manifest.pullRequest) || manifest.pullRequest < 1) {
    failures.push("pullRequest must be a positive integer")
  }
  if (typeof manifest.baseSha !== "string" || !sha1Pattern.test(manifest.baseSha)) {
    failures.push("baseSha must be a lowercase 40-character commit SHA")
  }
  if (typeof manifest.headSha !== "string" || !sha1Pattern.test(manifest.headSha)) {
    failures.push("headSha must be a lowercase 40-character commit SHA")
  }
  if (manifest.key !== `${String(manifest.baseSha)}:${String(manifest.headSha)}`) {
    failures.push("key must equal baseSha:headSha")
  }
  if (!Number.isInteger(manifest.pass) || manifest.pass < 0) {
    failures.push("pass must be a non-negative integer")
  }
  if (typeof manifest.recordedAt !== "string" || Number.isNaN(Date.parse(manifest.recordedAt))) {
    failures.push("recordedAt must be an ISO-8601 timestamp")
  }
  if (
    manifest.parentManifestHash !== null &&
    (typeof manifest.parentManifestHash !== "string" ||
      !sha256Pattern.test(manifest.parentManifestHash))
  ) {
    failures.push("parentManifestHash must be null or a SHA-256 hash")
  }
  if (manifest.pass === 0 && manifest.parentManifestHash !== null) {
    failures.push("pass 0 must not declare a parentManifestHash")
  }
  if (
    typeof manifest.pass === "number" &&
    manifest.pass > 0 &&
    manifest.parentManifestHash === null
  ) {
    failures.push("a resumed pass must declare its parentManifestHash")
  }

  const requiredSourceKinds = stringArray(
    manifest.requiredSourceKinds,
    "requiredSourceKinds",
    failures
  )
  if (new Set(requiredSourceKinds).size !== requiredSourceKinds.length) {
    failures.push("requiredSourceKinds contains duplicates")
  }
  for (const kind of REQUIRED_REVIEW_SOURCE_KINDS) {
    if (!requiredSourceKinds.includes(kind)) {
      failures.push(`requiredSourceKinds cannot omit ${kind}`)
    }
  }
  const requiredCollectionKinds = stringArray(
    manifest.requiredCollectionKinds,
    "requiredCollectionKinds",
    failures
  )
  if (new Set(requiredCollectionKinds).size !== requiredCollectionKinds.length) {
    failures.push("requiredCollectionKinds contains duplicates")
  }
  for (const kind of REQUIRED_REVIEW_COLLECTION_KINDS) {
    if (!requiredCollectionKinds.includes(kind)) {
      failures.push(`requiredCollectionKinds cannot omit ${kind}`)
    }
  }
  if (!isPlainObject(manifest.providerSnapshotHashes)) {
    failures.push("providerSnapshotHashes must be an object")
  } else {
    const providerKinds = Object.keys(manifest.providerSnapshotHashes)
    if (
      hashReviewProgressValue(providerKinds.sort((left, right) => left.localeCompare(right))) !==
      hashReviewProgressValue([...AUTHENTICATED_GITHUB_COLLECTION_KINDS].sort())
    ) {
      failures.push("providerSnapshotHashes must contain every authenticated GitHub collection")
    }
    for (const [kind, snapshotHash] of Object.entries(manifest.providerSnapshotHashes)) {
      if (
        !AUTHENTICATED_GITHUB_COLLECTION_KINDS.includes(kind) ||
        typeof snapshotHash !== "string" ||
        !sha256Pattern.test(snapshotHash)
      ) {
        failures.push(`providerSnapshotHashes has an invalid ${kind} hash`)
      }
    }
  }

  const collections = objectArray(manifest.collections, "collections", failures)
  const collectionScanHistory = stringArray(
    manifest.collectionScanHistory,
    "collectionScanHistory",
    failures
  )
  if (new Set(collectionScanHistory).size !== collectionScanHistory.length) {
    failures.push("collectionScanHistory contains duplicates")
  }
  /** @type {Set<string>} */
  const collectionIds = new Set()
  /** @type {Set<string>} */
  const collectionKinds = new Set()
  /** @type {Set<string>} */
  const collectionScanIds = new Set()
  for (const collection of collections) {
    if (typeof collection.id !== "string" || collection.id.length === 0) {
      failures.push("collection id must be a non-empty string")
    } else if (collectionIds.has(collection.id)) {
      failures.push(`duplicate collection id ${collection.id}`)
    } else {
      collectionIds.add(collection.id)
    }
    if (typeof collection.kind !== "string" || collection.kind.length === 0) {
      failures.push(`collection ${String(collection.id)} is missing kind`)
    } else if (collectionKinds.has(collection.kind)) {
      failures.push(`duplicate collection kind ${collection.kind}`)
    } else {
      collectionKinds.add(collection.kind)
    }
    if (typeof collection.scanId !== "string" || collection.scanId.length === 0) {
      failures.push(`collection ${String(collection.id)} is missing scanId`)
    } else if (collectionScanIds.has(collection.scanId)) {
      failures.push(`duplicate collection scanId ${collection.scanId}`)
    } else {
      collectionScanIds.add(collection.scanId)
    }
    if (!collectionScanHistory.includes(collection.scanId)) {
      failures.push(`collection ${String(collection.id)} scanId is missing from scan history`)
    }
    if (
      typeof collection.snapshotHash !== "string" ||
      !sha256Pattern.test(collection.snapshotHash)
    ) {
      failures.push(`collection ${String(collection.id)} has an invalid snapshotHash`)
    }
    if (collection.pageSize !== REVIEW_COLLECTION_PAGE_SIZE) {
      failures.push(
        `collection ${String(collection.id)} pageSize must equal ${REVIEW_COLLECTION_PAGE_SIZE}`
      )
    }
    if (!Number.isInteger(collection.pageCount) || collection.pageCount < 0) {
      failures.push(`collection ${String(collection.id)} has an invalid pageCount`)
    } else if (manifest.pass === 0 && collection.pageCount !== 1) {
      failures.push(`collection ${String(collection.id)} pass 0 must contain exactly one page`)
    }
    if (!Number.isInteger(collection.itemCount) || collection.itemCount < 0) {
      failures.push(`collection ${String(collection.id)} has an invalid itemCount`)
    } else if (
      Number.isInteger(collection.pageCount) &&
      collection.pageCount >= 0 &&
      collection.pageSize === REVIEW_COLLECTION_PAGE_SIZE &&
      collection.itemCount > collection.pageCount * collection.pageSize
    ) {
      failures.push(
        `collection ${String(collection.id)} itemCount exceeds its scanned-page capacity`
      )
    }
    if (typeof collection.exhausted !== "boolean") {
      failures.push(`collection ${String(collection.id)} is missing exhausted state`)
    }
    if (collection.lastCursor !== null && typeof collection.lastCursor !== "string") {
      failures.push(`collection ${String(collection.id)} has an invalid lastCursor`)
    }
    if (manifest.pass === 0 && collection.lastCursor !== null) {
      failures.push(`collection ${String(collection.id)} pass 0 must start at a null cursor`)
    }
    if (collection.exhausted === true && collection.nextCursor !== null) {
      failures.push(`collection ${String(collection.id)} is exhausted but has a nextCursor`)
    }
    if (
      collection.exhausted !== true &&
      (typeof collection.nextCursor !== "string" || collection.nextCursor.length === 0)
    ) {
      failures.push(`collection ${String(collection.id)} is open without a nextCursor`)
    }
    const observedSourceIds = stringArray(
      collection.observedSourceIds,
      `collection ${String(collection.id)} observedSourceIds`,
      failures
    )
    if (new Set(observedSourceIds).size !== observedSourceIds.length) {
      failures.push(`collection ${String(collection.id)} has duplicate observedSourceIds`)
    }
    if (
      Number.isInteger(collection.itemCount) &&
      collection.itemCount >= 0 &&
      collection.itemCount !== observedSourceIds.length
    ) {
      failures.push(
        `collection ${String(collection.id)} itemCount does not match observedSourceIds`
      )
    }
  }
  if (
    manifest.pass === 0 &&
    hashReviewProgressValue(collectionScanHistory) !==
      hashReviewProgressValue(
        [...collectionScanIds].sort((left, right) => left.localeCompare(right))
      )
  ) {
    failures.push("pass 0 collectionScanHistory must exactly match its collection scan IDs")
  }

  const sources = objectArray(manifest.sources, "sources", failures)
  /** @type {Set<string>} */
  const sourceIds = new Set()
  /** @type {Set<string>} */
  const chunkIds = new Set()
  for (const source of sources) {
    if (typeof source.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/@+%=-]*$/u.test(source.id)) {
      failures.push("source id must be a normalized stable identifier")
    } else if (sourceIds.has(source.id)) {
      failures.push(`duplicate source id ${source.id}`)
    } else {
      sourceIds.add(source.id)
    }
    if (typeof source.kind !== "string" || source.kind.length === 0) {
      failures.push(`source ${String(source.id)} is missing kind`)
    }
    if (typeof source.contentHash !== "string" || !sha256Pattern.test(source.contentHash)) {
      failures.push(`source ${String(source.id)} has an invalid contentHash`)
    }
    if (!Number.isInteger(source.contentLength) || source.contentLength < 0) {
      failures.push(`source ${String(source.id)} has an invalid contentLength`)
    }
    if (
      source.collectionId !== null &&
      (typeof source.collectionId !== "string" || !collectionIds.has(source.collectionId))
    ) {
      failures.push(`source ${String(source.id)} references an unknown collection`)
    }
    const sourceCollection = collections.find((collection) => collection.id === source.collectionId)
    if (
      requiredCollectionKinds.includes(source.kind) &&
      (sourceCollection === undefined || sourceCollection.kind !== source.kind)
    ) {
      failures.push(
        `source ${String(source.id)} must belong to its required ${String(source.kind)} collection`
      )
    }
    if (typeof source.pendingReconciliation !== "boolean") {
      failures.push(`source ${String(source.id)} is missing pendingReconciliation`)
    }

    const chunks = objectArray(source.chunks, `source ${String(source.id)} chunks`, failures)
    if (chunks.length === 0) {
      failures.push(`source ${String(source.id)} has no lossless chunks`)
      continue
    }
    let expectedStart = 0
    for (const [position, chunk] of chunks.entries()) {
      if (!isPlainObject(chunk)) {
        failures.push(`source ${String(source.id)} contains a non-object chunk`)
        continue
      }
      if (
        typeof chunk.id !== "string" ||
        !chunk.id.startsWith(`${String(source.id)}#`) ||
        chunk.id.length === String(source.id).length + 1
      ) {
        failures.push(`source ${String(source.id)} has an unstable chunk id`)
      } else if (chunkIds.has(chunk.id)) {
        failures.push(`duplicate chunk id ${chunk.id}`)
      } else {
        chunkIds.add(chunk.id)
      }
      if (chunk.index !== position) {
        failures.push(`chunk ${String(chunk.id)} has a non-contiguous index`)
      }
      if (chunk.start !== expectedStart) {
        failures.push(`chunk ${String(chunk.id)} leaves a source-position gap or overlap`)
      }
      if (!Number.isInteger(chunk.end) || chunk.end < expectedStart) {
        failures.push(`chunk ${String(chunk.id)} has an invalid end position`)
      } else {
        expectedStart = chunk.end
      }
      if (typeof chunk.contentHash !== "string" || !sha256Pattern.test(chunk.contentHash)) {
        failures.push(`chunk ${String(chunk.id)} has an invalid contentHash`)
      }
      if (
        !Number.isInteger(chunk.tokens) ||
        chunk.tokens < 0 ||
        chunk.tokens > REVIEW_PASS_ITEM_TOKEN_BUDGET
      ) {
        failures.push(
          `chunk ${String(chunk.id)} exceeds the ${REVIEW_PASS_ITEM_TOKEN_BUDGET}-token item budget`
        )
      }
      if (
        Number.isInteger(chunk.start) &&
        Number.isInteger(chunk.end) &&
        chunk.end >= chunk.start &&
        chunk.tokens !== calculateReviewProgressChunkTokenCount(chunk.start, chunk.end)
      ) {
        failures.push(
          `chunk ${String(chunk.id)} token count does not match its normalized-content span`
        )
      }
      if (chunk.coveredAtPass === null && chunk.coveredContentHash !== null) {
        failures.push(`chunk ${String(chunk.id)} has a coverage hash without a pass`)
      }
      if (
        chunk.coveredAtPass !== null &&
        (!Number.isInteger(chunk.coveredAtPass) ||
          chunk.coveredAtPass < 1 ||
          chunk.coveredAtPass > manifest.pass)
      ) {
        failures.push(`chunk ${String(chunk.id)} has an invalid coveredAtPass`)
      }
      if (chunk.coveredAtPass !== null && chunk.coveredContentHash !== chunk.contentHash) {
        failures.push(`chunk ${String(chunk.id)} has stale coverage for another content hash`)
      }
    }
    if (expectedStart !== source.contentLength) {
      failures.push(`source ${String(source.id)} chunks do not cover its complete content length`)
    }
  }

  const sourceById = new Map(
    sources.filter((source) => typeof source.id === "string").map((source) => [source.id, source])
  )
  for (const collection of collections) {
    const observedSourceIds = stringArray(
      collection.observedSourceIds,
      `collection ${String(collection.id)} observedSourceIds`,
      failures
    )
    for (const sourceId of observedSourceIds) {
      const source = sourceById.get(sourceId)
      if (source === undefined || source.collectionId !== collection.id) {
        failures.push(
          `collection ${String(collection.id)} observed unknown or mismatched source ${String(sourceId)}`
        )
      }
    }
    if (collection.exhausted === true) {
      const currentSourceIds = sources
        .filter(
          (source) => source.collectionId === collection.id && source.pendingReconciliation !== true
        )
        .map((source) => source.id)
        .sort((left, right) => String(left).localeCompare(String(right)))
      if (
        hashReviewProgressValue(currentSourceIds) !== hashReviewProgressValue(observedSourceIds)
      ) {
        failures.push(
          `collection ${String(collection.id)} exhaustion does not match its observed source ids`
        )
      }
    }
  }

  const passes = objectArray(manifest.passes, "passes", failures)
  if (passes.length !== manifest.pass) {
    failures.push("pass count does not match the pass ledger")
  }
  for (const [index, pass] of passes.entries()) {
    if (pass.number !== index + 1) {
      failures.push("pass ledger numbers must be contiguous")
      continue
    }
    if (
      typeof pass.key !== "string" ||
      !/^[0-9a-f]{40}:[0-9a-f]{40}$/u.test(pass.key) ||
      (pass.number === manifest.pass && pass.key !== manifest.key)
    ) {
      failures.push(`pass ${pass.number} has an invalid base/head key`)
    }
    const coveredChunks = objectArray(
      pass.coveredChunks,
      `pass ${String(pass.number)} coveredChunks`,
      failures
    )
    const coveredPairs = new Set()
    let calculatedTokens = 0
    for (const chunk of coveredChunks) {
      if (Number.isInteger(chunk.tokens)) {
        calculatedTokens += Number(chunk.tokens)
      }
    }
    if (pass.tokenCount !== calculatedTokens || pass.tokenCount > REVIEW_PASS_TOTAL_TOKEN_BUDGET) {
      failures.push(`pass ${pass.number} has an invalid token total`)
    }
    for (const covered of coveredChunks) {
      const pair = `${String(covered.id)}:${String(covered.contentHash)}`
      if (coveredPairs.has(pair)) {
        failures.push(`chunk coverage ${pair} is duplicated within pass ${pass.number}`)
      }
      coveredPairs.add(pair)
      if (
        typeof covered.id !== "string" ||
        covered.id.length === 0 ||
        typeof covered.contentHash !== "string" ||
        !sha256Pattern.test(covered.contentHash)
      ) {
        failures.push(`pass ${pass.number} records an invalid chunk identity or hash`)
      }
      if (
        !Number.isInteger(covered.tokens) ||
        covered.tokens < 0 ||
        covered.tokens > REVIEW_PASS_ITEM_TOKEN_BUDGET
      ) {
        failures.push(`pass ${pass.number} records an invalid chunk token count`)
      }
    }
    if (!isPlainObject(pass.collectionPages)) {
      failures.push(`pass ${pass.number} is missing collectionPages`)
    } else {
      for (const pageCount of Object.values(pass.collectionPages)) {
        if (
          !Number.isInteger(pageCount) ||
          pageCount < 0 ||
          pageCount > REVIEW_COLLECTION_PASS_PAGE_BUDGET
        ) {
          failures.push(`pass ${pass.number} exceeds a collection page budget`)
        }
      }
      for (const collectionId of Object.keys(pass.collectionPages)) {
        if (!collectionIds.has(collectionId)) {
          failures.push(`pass ${pass.number} records pages for an unknown collection`)
        }
      }
    }
    if (!isPlainObject(pass.collectionCursorTransitions)) {
      failures.push(`pass ${pass.number} is missing collectionCursorTransitions`)
    } else {
      for (const [collectionId, transitions] of Object.entries(pass.collectionCursorTransitions)) {
        if (!collectionIds.has(collectionId)) {
          failures.push(`pass ${pass.number} records cursor transitions for an unknown collection`)
        }
        if (!Array.isArray(transitions)) {
          failures.push(`pass ${pass.number} records a non-array cursor-transition ledger`)
          continue
        }
        const recordedPages = isPlainObject(pass.collectionPages)
          ? pass.collectionPages[collectionId]
          : undefined
        if (transitions.length !== recordedPages) {
          failures.push(
            `pass ${pass.number} cursor-transition ledger does not match collectionPages`
          )
        }
        for (const transition of transitions) {
          if (
            !isPlainObject(transition) ||
            (transition.lastCursor !== null && typeof transition.lastCursor !== "string") ||
            (transition.nextCursor !== null && typeof transition.nextCursor !== "string")
          ) {
            failures.push(`pass ${pass.number} records a malformed cursor transition`)
          }
        }
      }
      if (isPlainObject(pass.collectionPages)) {
        for (const [collectionId, pageCount] of Object.entries(pass.collectionPages)) {
          if (
            Number.isInteger(pageCount) &&
            pageCount > 1 &&
            !Object.hasOwn(pass.collectionCursorTransitions, collectionId)
          ) {
            failures.push(
              `pass ${pass.number} is missing cursor transitions for a multi-page collection advance`
            )
          }
        }
      }
    }
  }

  for (const source of sources) {
    for (const chunk of objectArray(
      source.chunks,
      `source ${String(source.id)} chunks`,
      failures
    )) {
      if (
        chunk.coveredAtPass !== null &&
        !passes.some(
          (pass) =>
            pass.number === chunk.coveredAtPass &&
            objectArray(
              pass.coveredChunks,
              `pass ${String(pass.number)} coveredChunks`,
              failures
            ).some(
              (covered) =>
                covered.id === chunk.id &&
                covered.contentHash === chunk.coveredContentHash &&
                covered.tokens === chunk.tokens
            )
        )
      ) {
        failures.push(`chunk ${String(chunk.id)} coverage has no matching pass-ledger entry`)
      }
    }
  }

  const findings = objectArray(manifest.findings, "findings", failures)
  /** @type {Set<string>} */
  const findingIds = new Set()
  for (const finding of findings) {
    if (typeof finding.id !== "string") {
      failures.push("finding must have a stable id")
      continue
    }
    if (findingIds.has(finding.id)) {
      failures.push(`duplicate finding id ${finding.id}`)
    }
    findingIds.add(finding.id)
    const source = sources.find((candidate) => candidate.id === finding.sourceId)
    const chunks = objectArray(source?.chunks, `source ${String(source?.id)} chunks`, failures)
    const chunk = chunks.find((candidate) => candidate.id === finding.chunkId)
    if (chunk === undefined || chunk.contentHash !== finding.contentHash) {
      failures.push(`finding ${finding.id} references stale or missing coverage`)
    }
    if (typeof finding.summaryHash !== "string" || !sha256Pattern.test(finding.summaryHash)) {
      failures.push(`finding ${finding.id} has an invalid summaryHash`)
    }
    if (
      !Number.isInteger(finding.foundAtPass) ||
      finding.foundAtPass < 1 ||
      finding.foundAtPass > manifest.pass
    ) {
      failures.push(`finding ${finding.id} has an invalid foundAtPass`)
    } else {
      const discoveryPass = passes.find((pass) => pass.number === finding.foundAtPass)
      const discoveryCoverage = objectArray(
        discoveryPass?.coveredChunks,
        `pass ${String(finding.foundAtPass)} coveredChunks`,
        failures
      )
      if (
        !discoveryCoverage.some(
          (covered) => covered.id === finding.chunkId && covered.contentHash === finding.contentHash
        )
      ) {
        failures.push(`finding ${finding.id} has no matching discovery-pass coverage`)
      }
    }
    if (finding.status !== "open" && finding.status !== "resolved") {
      failures.push(`finding ${finding.id} has an invalid status`)
    }
    if (finding.status === "open" && finding.resolvedAtPass !== undefined) {
      failures.push(`finding ${finding.id} is open but has a resolvedAtPass`)
    }
    if (
      finding.status === "resolved" &&
      (!Number.isInteger(finding.resolvedAtPass) ||
        finding.resolvedAtPass < finding.foundAtPass ||
        finding.resolvedAtPass > manifest.pass)
    ) {
      failures.push(`finding ${finding.id} has an invalid resolvedAtPass`)
    }
  }

  const failuresList = objectArray(manifest.failures, "failures", failures)
  /** @type {Set<string>} */
  const failureIds = new Set()
  for (const failure of failuresList) {
    if (typeof failure.id !== "string") {
      failures.push("failure must have a stable id")
      continue
    }
    if (failureIds.has(failure.id)) {
      failures.push(`duplicate failure id ${failure.id}`)
    }
    failureIds.add(failure.id)
    if (!allowedFailureCodes.has(failure.code)) {
      failures.push(`failure ${failure.id} uses an unsupported code`)
    }
    if (typeof failure.sourceId !== "string" || failure.sourceId.length === 0) {
      failures.push(`failure ${failure.id} has an invalid sourceId`)
    }
    if (typeof failure.evidenceHash !== "string" || !sha256Pattern.test(failure.evidenceHash)) {
      failures.push(`failure ${failure.id} has an invalid evidenceHash`)
    }
    if (
      !Number.isInteger(failure.detectedAtPass) ||
      failure.detectedAtPass < 1 ||
      failure.detectedAtPass > manifest.pass
    ) {
      failures.push(`failure ${failure.id} has an invalid detectedAtPass`)
    }
    if (failure.status !== "open" && failure.status !== "resolved") {
      failures.push(`failure ${failure.id} has an invalid status`)
    }
    if (failure.status === "open" && failure.resolvedAtPass !== undefined) {
      failures.push(`failure ${failure.id} is open but has a resolvedAtPass`)
    }
    if (
      failure.status === "resolved" &&
      (!Number.isInteger(failure.resolvedAtPass) ||
        failure.resolvedAtPass < failure.detectedAtPass ||
        failure.resolvedAtPass > manifest.pass)
    ) {
      failures.push(`failure ${failure.id} has an invalid resolvedAtPass`)
    }
  }

  if (!isPlainObject(manifest.lineage)) {
    failures.push("lineage must be an object")
  } else {
    for (const field of [
      "reusedChunkIds",
      "invalidatedChunkIds",
      "removedSourceIds",
      "invalidatedFindingIds",
    ]) {
      const ids = stringArray(manifest.lineage[field], `lineage.${field}`, failures)
      if (new Set(ids).size !== ids.length) {
        failures.push(`lineage.${field} contains duplicates`)
      }
      const sorted = [...ids].sort((left, right) => left.localeCompare(right))
      if (hashReviewProgressValue(ids) !== hashReviewProgressValue(sorted)) {
        failures.push(`lineage.${field} must be sorted`)
      }
    }
  }

  if (failures.length > 0) {
    return failures
  }

  if (!hasManifestContainerShape(manifest)) {
    return ["manifest is missing a required container field"]
  }

  const validManifest = manifest
  const coverage = collectCoverage(validManifest)
  if (
    hashReviewProgressValue(validManifest.completedChunks) !==
    hashReviewProgressValue(coverage.completedChunks)
  ) {
    failures.push("completedChunks does not match current hashed coverage")
  }
  if (
    hashReviewProgressValue(validManifest.completedSourceIds) !==
    hashReviewProgressValue(coverage.completedSourceIds)
  ) {
    failures.push("completedSourceIds does not match current source coverage")
  }
  if (
    hashReviewProgressValue(validManifest.remainingChunkIds) !==
    hashReviewProgressValue(coverage.remainingChunkIds)
  ) {
    failures.push("remainingChunkIds does not match current source coverage")
  }
  if (validManifest.inventoryHash !== calculateInventoryHash(validManifest)) {
    failures.push("inventoryHash does not match the current source inventory")
  }
  if (validManifest.coverageHash !== hashReviewProgressValue(coverage.completedChunks)) {
    failures.push("coverageHash does not match completedChunks")
  }
  if (validManifest.status !== calculateStatus(validManifest)) {
    failures.push("status does not match findings, failures, and required coverage")
  }
  if (validManifest.manifestHash !== hashReviewProgressManifest(validManifest)) {
    failures.push("manifestHash does not match the manifest body")
  }

  return failures
}

/**
 * @param {unknown} manifest
 * @returns {ReviewProgressManifest}
 */
export function assertReviewProgressManifest(manifest) {
  const failures = validateReviewProgressManifest(manifest)
  if (failures.length > 0 || !hasManifestContainerShape(manifest)) {
    throw new ReviewProgressValidationError(failures)
  }
  return manifest
}

/**
 * @param {unknown} manifest
 * @returns {ReviewProgressManifest}
 */
export function assertReviewProgressComplete(manifest) {
  const validManifest = assertReviewProgressManifest(manifest)
  if (validManifest.status !== "complete") {
    const reasons = collectReviewProgressIncompleteReasons(validManifest)
    if (validManifest.status === "changes_requested") {
      reasons.unshift("one or more findings require changes")
    } else if (validManifest.status === "blocked") {
      reasons.unshift("one or more required inputs failed closed")
    }
    throw new ReviewProgressValidationError(reasons)
  }
  return validManifest
}
