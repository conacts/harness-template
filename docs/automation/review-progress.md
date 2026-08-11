# Resumable Review Progress

This document defines durable, append-only review progress for pull requests
whose complete evidence cannot fit one reviewer pass. Read it with
[`reviewer-automation.md`](./reviewer-automation.md),
[`durable-handoffs.md`](./durable-handoffs.md), and
[`../harness/signoff.md`](../harness/signoff.md).

The executable schema/reconciler, validator, and marker-chain parser live in
`scripts/review-progress.mjs`, `scripts/review-progress-validation.mjs`, and
`scripts/review-progress-marker.mjs`. Operator commands obtain the PR author,
current base/head SHAs, and complete paginated snapshots of changed files,
top-level conversation comments, submitted reviews, review threads, check
runs, and commit statuses directly from GitHub through authenticated `gh api`
requests. They do not accept a caller-supplied identity or comment transcript.
Validate the current trusted marker chain with:

```bash
pnpm review-progress:check -- --repo owner/repository --pr 123
pnpm review-progress:check -- --require-complete --repo owner/repository --pr 123
```

Both commands are read-only and emit one JSON result. `--require-complete`
fails until the latest manifest proves complete current coverage. It does not
approve or merge the PR; the ordinary exact-head review gates still apply.
GitHub's current base/head must equal the latest manifest key,
so a previously complete chain fails after either ref advances.
Each emitted manifest also seals authenticated per-collection freshness hashes.
The checker re-fetches those collections and fails when files, ordinary
comments, reviews, thread state, or checks changed without a later scan and
marker. Progress-marker comments are excluded from the conversation freshness
hash so publishing the authenticated state does not invalidate itself.

Every comment containing a marker must be authored by an identity in
`scripts/review-progress-policy.mjs`, and that identity must differ from the PR
author. Missing author metadata, an untrusted author, raw Markdown input, or
more than one marker in a comment fails closed. This provenance check prevents
a contributor from self-certifying a handcrafted complete chain.

Create or advance the next marker with an idempotent JSON request:

```bash
pnpm review-progress:advance -- <advance-request.json
```

```json
{
  "parentManifestHash": "<sha256>",
  "snapshot": { "...": "ReviewProgressSnapshot" },
  "pass": { "...": "ReviewProgressPassInput; omit for pass 0" }
}
```

The request contains the complete current `snapshot`, an explicit
`parentManifestHash`, and `pass` input when advancing. The command derives the
repository and PR from the snapshot, fetches their authenticated metadata and
complete paginated comment stream, and rejects any caller-supplied `transcript`
field. Use `parentManifestHash: null` only to create pass 0. The command
reconciles and seals the next manifest, replaces any caller value with the
authenticated provider freshness hashes, validates the complete trusted
chain, and emits one parseable JSON result whose `markers` array contains the
exact PR-comment bodies to append in order. A compact manifest uses one entry.
A larger manifest is encoded into contiguous authenticated segments, each
below GitHub's 65,536-character comment limit. Missing, reordered, duplicated,
mixed-author, or corrupted segments fail closed. Unlike the read-only checker,
the advance command may ingest a chain whose latest key or provider state is
stale, but its newly sealed candidate must match GitHub's current base/head and
provider snapshots. This is the only path that converts old coverage into a
validated current-key child. It does not mutate GitHub. Replaying a request
after all marker entries appear returns the same `markers` with
`alreadyPresent: true`; a different child for the parent fails instead of
creating a fork.

## Resource Budgets, Not Eligibility Gates

One review pass may admit at most:

- 10,000 normalized tokens for one lossless chunk; and
- 120,000 normalized tokens across the pass.

One repository-owned normalized review token equals one code unit in the
normalized content addressed by the chunk offsets. Therefore every chunk's
`tokens` value must equal `end - start`; a caller cannot report a smaller or
zero count for nonempty evidence. The conservative count is deterministic and
does not depend on a caller-selected model tokenizer.

One collection page contains at most 100 items, and one pass may advance at
most 10 pages in any collection. These limits bound one model invocation. They
do not limit the total evidence a pull request may require and do not make a
large pull request ineligible for review.

The initial pass-0 manifest has no pass ledger, so it must contain exactly one
page per collection, and that page must start with `lastCursor: null`. Every
later pass may use the full 10-page budget with the page and
cursor-transition ledgers below, but every newly identified scan also starts
from the initial null cursor and reads at least one initial page.

The per-pass page ledger must equal the actual cumulative `pageCount` increase
for each continuing scan, or the complete page count for a newly identified
scan. A cursor, snapshot, item inventory, or exhaustion change without that
page advancement is invalid. Omitted advancement, a larger jump, or claiming
any new scan without reading a page fails validation rather than creating
false progress. A continuing scan must start at its previously recorded
`nextCursor`, and its observed stable-source inventory must grow monotonically
across pages; page counts cannot hide a skipped cursor or discarded earlier
evidence. A pass that reads more than one page also records every page's input
and output cursor. The cursor ledger must start at the prior `nextCursor`, chain
without gaps, and end at the collection's recorded cursor state. For a newly
identified scan, the cursor ledger starts at `null`; omitting that ledger for a
single-page new scan is valid only when its recorded `lastCursor` is `null`.
Collection scan IDs are append-only history: a new scan ID is recorded once and
cannot be replayed after a later scan supersedes it.

When the next required chunk or page would exceed a pass budget, stop before
reading it, append the next valid `codex-review-progress` manifest, release the
review lease, and let a later independent read-only pass resume. Size alone
must not produce `verdict: blocked`, `status:needs-human`, Linear
`Needs Human Assistance`, or a required split. A coherent split may still be
recommended after the change is reviewed when it materially improves delivery.

## Required Inventory

The current manifest names every required source kind:

- base-to-head diff;
- changed-file collection;
- Linear description, relations, acceptance criteria, and other issue context;
- Linear comments;
- PR conversation comments;
- submitted reviews;
- review threads;
- required and optional checks;
- root, package, and change-specific contracts; and
- issue-required verification evidence.

Empty collections remain explicit exhausted sources; they are not omitted.
Every collection records a stable collection id, scan id, snapshot hash, page
size, page and item counts, last cursor, next cursor, exhaustion, and the
stable source ids observed in that scan. Reaching the per-pass page budget is
progress, not exhaustion. A collection kind retains the same stable collection
id across the entire chain; only its scan id changes when a fresh scan begins.

Use normalized stable ids derived from provider identity, never list position:

```text
diff:path:<percent-encoded-path>
file:path:<percent-encoded-path>
linear:issue:HAR-N
linear:comment:<uuid>
github:comment:<database-id>
github:review:<database-id>
github:thread:<graphql-node-id>
github:check:<suite-or-run-id>:<context>
contract:path:<percent-encoded-path>
verification:<stable-evidence-id>
```

Each source records its normalized-content SHA-256 and complete content length.
Each lossless chunk records a source-prefixed id, zero-based index, contiguous
start/end offsets, SHA-256, and normalized token count. Chunk positions must
cover the source from offset zero through its full length without a gap,
overlap, duplicate id, or oversized item. These facts make a missing or stale
chunk mechanically detectable.

## Manifest Chain

The first inventory is pass `0`. Every completed pass appends the single marker
emitted by `pnpm review-progress:advance` as one new trusted-reviewer PR
comment; never edit an older progress marker. Each manifest records:

- schema version, immutable GitHub `owner/name`, Linear issue, PR number, base
  SHA, head SHA, and the exact `baseSha:headSha` key;
- pass number, timestamp, parent-manifest hash, inventory hash, and current
  manifest hash;
- required source and collection kinds, sources, chunks, collections, and
  cursor exhaustion;
- the per-pass chunk/token/page and per-page cursor-transition ledger;
- current-hash completed chunks and sources, remaining chunks, and a coverage
  hash;
- stable findings and fail-closed input failures; and
- reconciliation evidence naming reused, invalidated, and removed coverage.

The payload is canonical JSON inside the HTML marker:

```md
<!-- codex-review-progress
{
  "schemaVersion": 1,
  "repository": "owner/repository",
  "linearIssue": "HAR-N",
  "pullRequest": 123,
  "baseSha": "<40-hex>",
  "headSha": "<40-hex>",
  "key": "<base-sha>:<head-sha>",
  "pass": 2,
  "parentManifestHash": "<sha256>",
  "inventoryHash": "<sha256>",
  "coverageHash": "<sha256>",
  "status": "in_progress|changes_requested|blocked|complete",
  "sources": [],
  "collections": [],
  "passes": [],
  "findings": [],
  "failures": [],
  "completedChunks": [],
  "completedSourceIds": [],
  "remainingChunkIds": [],
  "lineage": {}
}
-->
```

The full field contract is enforced by the source-owned review-progress
modules; prose and external prompts must not maintain a second permissive
parser. A truncated
marker, broken parent chain, duplicate source/chunk/pass, non-contiguous source
coverage, stale coverage hash, unsupported failure code, incorrect derived
status, mismatched collection transition ledger, or mismatched
inventory/coverage/manifest hash fails validation.

## Reconciliation And Reuse

Before every pass, re-read the PR base/head and collection freshness facts.
Reconcile the complete current inventory by stable id and content hash:

- reuse a covered chunk only when its source hash, stable id, and SHA-256 are
  unchanged;
- queue a new or changed chunk;
- remove a source only after its current collection scan is exhausted;
- retain an unseen source as pending, non-complete evidence while a restarted
  collection scan is still open;
- preserve a finding only while its referenced chunk hash is unchanged; and
- record every reused, invalidated, removed, or finding-invalidated id in the
  new manifest lineage.

Repository- or issue-specific required source and collection kinds are
monotonic across the marker chain. A later snapshot may add requirements but
cannot remove a prior requirement without a future explicit, validated policy
transition.

Coverage reuse is strictly immediate-predecessor based. A changed, reappeared,
or previously uncovered chunk stays uncovered unless the current pass ledger
records its current hash and token count. Returning to a hash seen in an older
pass never restores that older coverage, but a later pass may record the same
id/hash pair again after invalidation and fresh review. Coverage identities are
therefore unique within each pass rather than across the append-only history.

The append-only marker chain also preserves outcome history. An unchanged
finding remains present until a later pass resolves it; it may disappear only
when reconciliation records its chunk-hash invalidation. Required-input
failures remain present permanently. Finding and failure identities are
immutable, resolutions move only from open to resolved in the current pass,
and resolved outcomes cannot reopen or change their resolution pass. Resolving
a source failure requires fresh current-pass coverage for every current chunk
of that source at its current hash. Resolving a collection failure, or a
failure for a source removed by an exhausted replacement scan, requires a
page/cursor advancement in that collection. Reusing an unchanged snapshot with
no new coverage or collection advancement cannot clear a fail-closed condition.
Likewise, a collection source cannot appear in removal lineage while its
replacement scan is still open; exhaustion must first prove the item absent.

A base or head change creates a new `baseSha:headSha` key and requires every
required collection to use a fresh scan id that did not appear in the prior
manifest and to read at least one page under the new key. A prior exhausted
cursor or snapshot hash never certifies the new key. The new inventory includes
the current diff, changed files, checks, contracts, and exact-head verification.
Unchanged chunks from those and other sources may be reused only by id-and-hash
equality. A conversation, Linear comment, review, thread, or check change starts
a new collection scan; unchanged items may be reused, while new or changed
items remain queued. Deletion is accepted only after exhaustion proves the item
is absent. A later snapshot cannot omit a previously open collection; it must
continue that scan or replace it with an explicit, valid collection state.

Immediately before a final decision, refresh the PR head, base, collection
freshness facts, unresolved threads, and checks. Any change requires another
reconciliation manifest. Cursor position or a prior exhaustion claim from an
older snapshot never proves current exhaustion by itself.

## Outcomes

Progress has four outcomes:

- `in_progress`: keep Linear `In Review`, add no response or human-assistance
  label, and leave the next bounded pass to a reviewer;
- `changes_requested`: immediately publish the normal
  `codex-review-decision`, add `status:needs-review-response`, keep Linear
  `In Review`, and route the finding to the responder even when other coverage
  remains;
- `blocked`: use only for genuinely unreadable, truncated, collection-error,
  or integrity-invalid required evidence and follow the normal ticket-blocker
  path; and
- `complete`: the coverage gate is satisfied, but merge remains unauthorized
  until the independent reviewer also proves exact-head signoff, required
  checks and evidence, no actionable thread, mergeability, and every ordinary
  acceptance invariant.

The schema deliberately has no size failure code. Exceeding a per-pass token or
page budget rejects that pass plan so the reviewer selects less work; it does
not create a blocker manifest.

## Findings And Response

A finding records a stable id, source id, chunk id and content hash, summary
hash, and discovery pass. The reviewer publishes a normal
`changes_requested` decision that cites the manifest hash and finding ids. The
responder fixes the selected signal on the existing PR branch and leaves its
ordinary exact-head handoff.

The response commit does not inherit approval or complete coverage. A later
reviewer creates a new head-keyed manifest, reuses only unchanged chunk hashes,
queues the changed diff/check/conversation inputs, and completes independent
review of the response head.

## Completion Invariants

`status: complete` is valid only when:

- every required source and collection kind exists;
- every source is fully chunked and every current chunk is covered at its
  current hash;
- no source is pending reconciliation;
- every required collection is exhausted with `nextCursor: null`;
- the first collection inventory and every later collection transition stay
  within their per-pass page budgets, with exact page-ledger and cursor proof;
- each collection item count fits within its scanned-page capacity and exactly
  matches its unique observed source inventory;
- completed and remaining coverage exactly match the source inventory;
- every pass-ledger chunk matches the current source chunk's id, content hash,
  and token count;
- every resolved required-input failure has full current-source chunk coverage
  or collection advancement recorded in its resolution pass;
- no finding or required-input failure remains open; and
- every manifest and parent hash validates.

Only after that machine check passes may the reviewer apply the unchanged merge
contract in `reviewer-automation.md`. Partial coverage can request changes, but
it can never approve or merge.
