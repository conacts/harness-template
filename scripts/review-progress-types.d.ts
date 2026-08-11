export interface ReviewProgressSnapshotChunk {
  id: string
  index: number
  start: number
  end: number
  contentHash: string
  tokens: number
}

export interface ReviewProgressChunk extends ReviewProgressSnapshotChunk {
  coveredAtPass: number | null
  coveredContentHash: string | null
}

export interface ReviewProgressSnapshotSource {
  id: string
  kind: string
  contentHash: string
  contentLength: number
  collectionId: string | null
  chunks: ReviewProgressSnapshotChunk[]
}

export interface ReviewProgressSource extends Omit<ReviewProgressSnapshotSource, "chunks"> {
  pendingReconciliation: boolean
  chunks: ReviewProgressChunk[]
}

export interface ReviewProgressCollection {
  id: string
  kind: string
  scanId: string
  snapshotHash: string
  pageSize: number
  pageCount: number
  itemCount: number
  lastCursor: string | null
  nextCursor: string | null
  exhausted: boolean
  observedSourceIds: string[]
}

export interface ReviewProgressCoveredChunk {
  id: string
  contentHash: string
  tokens: number
}

interface ReviewProgressCursorTransition {
  lastCursor: string | null
  nextCursor: string | null
}

interface ReviewProgressCompletedChunk {
  id: string
  contentHash: string
  coveredAtPass: number
}

interface ReviewProgressPassRecord {
  number: number
  key: string
  coveredChunks: ReviewProgressCoveredChunk[]
  tokenCount: number
  collectionPages: Record<string, number>
  collectionCursorTransitions: Record<string, ReviewProgressCursorTransition[]>
}

export interface ReviewProgressFinding {
  id: string
  sourceId: string
  chunkId: string
  contentHash: string
  summaryHash: string
  status: "open" | "resolved"
  foundAtPass: number
  resolvedAtPass?: number
}

interface ReviewProgressFailure {
  id: string
  sourceId: string
  code: "collection_error" | "integrity_error" | "truncated" | "unreadable"
  evidenceHash: string
  status: "open" | "resolved"
  detectedAtPass: number
  resolvedAtPass?: number
}

interface ReviewProgressLineage {
  reusedChunkIds: string[]
  invalidatedChunkIds: string[]
  removedSourceIds: string[]
  invalidatedFindingIds: string[]
}

export interface ReviewProgressManifest {
  schemaVersion: number
  repository: string
  linearIssue: string
  pullRequest: number
  baseSha: string
  headSha: string
  key: string
  pass: number
  recordedAt: string
  parentManifestHash: string | null
  requiredSourceKinds: string[]
  requiredCollectionKinds: string[]
  providerSnapshotHashes: Record<string, string>
  sources: ReviewProgressSource[]
  collections: ReviewProgressCollection[]
  collectionScanHistory: string[]
  passes: ReviewProgressPassRecord[]
  findings: ReviewProgressFinding[]
  failures: ReviewProgressFailure[]
  lineage: ReviewProgressLineage
  completedChunks: ReviewProgressCompletedChunk[]
  completedSourceIds: string[]
  remainingChunkIds: string[]
  inventoryHash: string
  coverageHash: string
  status: "in_progress" | "changes_requested" | "blocked" | "complete"
  manifestHash: string
}

export interface ReviewProgressSnapshot {
  repository: string
  linearIssue: string
  pullRequest: number
  baseSha: string
  headSha: string
  recordedAt: string
  requiredSourceKinds?: string[]
  requiredCollectionKinds?: string[]
  providerSnapshotHashes?: Record<string, string>
  sources: ReviewProgressSnapshotSource[]
  collections: ReviewProgressCollection[]
}

interface ReviewProgressFindingInput {
  id: string
  chunkId: string
  summaryHash: string
}

interface ReviewProgressFailureInput {
  id: string
  sourceId: string
  code: ReviewProgressFailure["code"]
  evidenceHash: string
}

export interface ReviewProgressPassInput {
  coveredChunkIds?: string[]
  collectionPages?: Record<string, number>
  collectionCursorTransitions?: Record<string, ReviewProgressCursorTransition[]>
  findings?: ReviewProgressFindingInput[]
  failures?: ReviewProgressFailureInput[]
  resolvedFindingIds?: string[]
  resolvedFailureIds?: string[]
}

export interface ReviewProgressCommentTranscript {
  repository: string
  pullRequest: number
  baseSha: string
  headSha: string
  pullRequestAuthor: { login: string }
  providerSnapshotHashes: Record<string, string>
  comments: Array<{
    id: string | number
    author: { login: string }
    body: string
  }>
}

export interface ReviewProgressAdvanceRequest {
  parentManifestHash: string | null
  snapshot: ReviewProgressSnapshot
  pass?: ReviewProgressPassInput
}

export interface ReviewProgressCoverage {
  completedChunks: ReviewProgressCompletedChunk[]
  remainingChunkIds: string[]
  completedSourceIds: string[]
}

export type ReviewProgressAction =
  | {
      action: "continue_review"
      verdict: null
      linearState: "In Review"
      nextOwner: "reviewer"
      addLabels: string[]
      removeLabels: string[]
      mergeAuthorized: false
    }
  | {
      action: "changes_requested"
      verdict: "changes_requested"
      linearState: "In Review"
      nextOwner: "responder"
      addLabels: string[]
      removeLabels: string[]
      mergeAuthorized: false
    }
  | {
      action: "ticket_blocker"
      verdict: "blocked"
      linearState: "Needs Human Assistance"
      nextOwner: "recovery-operator"
      addLabels: string[]
      removeLabels: string[]
      mergeAuthorized: false
    }
  | {
      action: "coverage_complete"
      verdict: null
      linearState: "In Review"
      nextOwner: "reviewer/merger"
      addLabels: string[]
      removeLabels: string[]
      mergeAuthorized: false
      requiredExternalGates: string[]
    }
