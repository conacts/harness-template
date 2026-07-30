# Reviewer And Merger Automation

The reviewer independently validates one Codex pull request and either requests
bounded changes, records a ticket blocker, or squash-merges it. Read this with
[`autonomous-development.md`](./autonomous-development.md),
[`../harness/linear.md`](../harness/linear.md), and
[`../harness/signoff.md`](../harness/signoff.md).

## Independence

The reviewer owns the forward transition:

```text
In Review -> Done
```

It must not edit implementation files, commit, push to the PR branch, resolve a
finding by changing code, or merge a PR it has not independently inspected.
Requested changes are handed to the responder.

## Preflight

Follow the common preflight and systemic circuit-breaker protocol. Confirm
Linear and GitHub reads, merge permission, current `main`, and the ability to
read exact commit statuses. A matching open breaker makes this run a no-op.

Missing merge permission, repository-wide inability to read `signoff/ci`, or a
shared authentication failure is systemic. A single PR conflict, missing test,
or acceptance ambiguity is ticket-specific.

## Selection And Lease

Use one state-filtered Linear candidate query with `limit <= 25`, then hydrate
only the issue linked to the one selected PR. Do not scan all Backlog issues or
issue comments during routine reviewer preflight.

Select at most one open PR that:

- targets `main`;
- has a head beginning `codex/har-`, a Codex automation label, or a clear
  `HAR-N` reference;
- resolves to one Linear issue in `In Review`;
- is not protected by an unexpired `<!-- codex-review-lease -->`; and
- does not currently have `status:needs-review-response` or
  `status:needs-human`.

Among otherwise eligible stable heads with completed checks, prefer:

1. a PR with a successful responder handoff on its current head that has not
   received a later reviewer decision;
2. a PR whose linked issue directly blocks a successor that otherwise appears
   ready; and
3. the oldest remaining PR.

This priority keeps sequential Linear chains moving without reserving a merger
for a particular builder or weakening independent review. Skip legacy
`codex/issue-*` PRs unless a human explicitly opts them in.

Before detailed review, leave a one-hour review lease comment containing agent
id, host, PR, Linear issue, branch, head SHA, and expiry. Re-read the PR head
after the lease; stop if it changed.

## Review Inputs

Independently inspect:

- the full Linear description, relations, acceptance criteria, and latest
  comments;
- the diff from current `main`, not only the PR summary;
- root and relevant package `AGENTS.md` files and durable docs;
- PR conversation, submitted reviews, and unresolved review threads;
- required and optional check results;
- `signoff/ci` for the exact current head;
- targeted unit, integration, API/journey, browser, migration, or provider
  evidence named by the issue; and
- mergeability and conflicts against current `main`.

Use read-only commands and rerun focused verification when evidence is missing
or risk warrants it. The reviewer may choose additional checks, but it should
not require broad verification by habit when targeted proof is sufficient.

### Bounded input envelope

The reviewer must prove that every required collection was exhausted before it
records a decision. Paginate issue comments, PR conversation, reviews, review
threads, checks, and changed files at no more than 100 items per page and 10
pages per collection. Record the final cursor or explicit end-of-collection
result in the review evidence; reaching a page cap is not exhaustion.

Model-visible inputs must also stay within both of these hard limits:

- at most 10,000 tokens for one normalized item or lossless chunk; and
- at most 120,000 tokens across all issue, diff, contract, discussion, check,
  and verification inputs in one review run.

Chunk oversized text with stable source and position identifiers so omissions
are detectable. Do not summarize, sample, or drop required evidence to fit the
envelope. If a collection reaches its page cap, an item cannot be chunked
losslessly, or the complete review would exceed the total budget, stop before
`changes_requested` or `merge`. Record `verdict: blocked`, follow the ticket
blocker protocol, add `status:needs-human`, and request either a bounded PR split
or a named manual review of the oversize evidence. Include measured item,
page, and token counts plus the exact uninspected sources in that handoff.

## Decision

Record one parseable PR comment:

```md
<!-- codex-review-decision
linear_issue: HAR-N
head_sha: <sha>
verdict: changes_requested|blocked|merge
reviewed_at: <timestamp>
-->
```

### Changes requested

Use this when the issue remains clear and the finding is fixable on the current
branch.

- leave concise, actionable findings with file/line references when possible;
- distinguish correctness, security, acceptance, and evidence gaps from style;
- add `status:needs-review-response`;
- keep the Linear issue `In Review`; and
- record next owner `responder`.

Do not create a follow-up issue for a defect required by the current acceptance
criteria.

### Ticket blocker

Use this when a decision, credential, external dependency, unsafe scope change,
or unresolved relation prevents safe completion.

- follow the shared ticket-blocker protocol;
- add `status:needs-human` and remove `status:needs-review-response` when human
  action, rather than code response, is required;
- move the issue to `Needs Human Assistance`;
- record an open `<!-- codex-ticket-blocker -->` marker with a stable blocker
  key, prior state, PR, branch, exact head, evidence, and requested action so
  the recovery operator can prove or reject a later restoration;
- mention `@Connor Sheehan` with the exact requested action; and
- do not close or merge the PR automatically.

The reviewer does not restore its own blocked decision. After the external
action is objectively complete, the recovery operator may return the unchanged,
exact-head-signed PR to `In Review` under the shared recovery contract; the
next independent reviewer still owns any merge decision.

### Merge

Merge only when all of these are true:

- the Linear issue is `In Review` and its acceptance criteria are satisfied;
- the reviewed head still equals the PR head;
- `signoff/ci` is successful for that exact head;
- issue-required targeted evidence is present and credible;
- no required check is failing or pending;
- no unresolved actionable review thread remains;
- the PR is mergeable against current `main`;
- no secret, generated local state, or unrelated broad change is included; and
- relevant authorization, tenant, durability, audit, provider, and browser
  boundaries are covered honestly.

Optional preview deployments and manual cloud parity do not block merge unless
the issue requires them or the failure is attributable to the change.

Immediately before merge, re-read the PR head and exact-head status. Use squash
merge into `main`. Do not bypass branch protections or use an admin override.

After merge:

1. confirm GitHub reports the PR merged;
2. record PR URL, reviewed head, merge commit, signoff, verification, and
   acceptance summary on the Linear issue;
3. move the issue to `Done`;
4. inspect directly blocked successors and, under active program control,
   reapply the complete bounded graph preflight before promoting only those
   that satisfy the shared promotion contract; and
5. record the merge and promotions on the Linear Harness Automation Operations
   Ledger, using GitHub issue #9 only when Linear is unavailable.

If GitHub merges but Linear cannot be updated, record a systemic Linear blocker
when possible. The PR reconciler must later reflect the already-merged PR into
Linear; never attempt a second merge.

## Completion Test

The reviewer is healthy when it can reject unsafe work without changing code,
merge a valid exact-head-signed PR without relying on builder assertions, move
the linked issue to `Done`, and make newly unblocked ready work visible to the
next builder.
