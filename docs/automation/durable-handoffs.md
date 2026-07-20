# Durable Automation Handoffs

This document defines when unattended implementation work becomes durable and
what an automation may do when a blocker appears. Read it with
[`autonomous-development.md`](./autonomous-development.md) and the selected
role document.

## Core Rule

A coherent, bounded fix should not exist only in an automation workspace after
its focused checks pass. The builder or responder must commit and push that fix
to its already-owned remote branch immediately, before broad signoff, browser
proof, provider checks, or unrelated follow-up work.

Pushing a commit makes work recoverable; it does not make the work complete.
Only a successful exact-head `signoff/ci` plus the role-specific handoff may
claim readiness for review.

Never push secrets, runtime state, ambiguous unrelated edits, or a fix whose
focused checks fail. Never force-push merely to preserve work.

## Blocked Before Work: No-op

If common preflight finds a matching open systemic breaker, or selection finds
an open ticket blocker, the role must not lease, edit, commit, push, change a
label, or move Linear state. It leaves the existing blocker authoritative and
records only the deduplicated no-op comment allowed by the ledger contract.

The comment must name the role, host, run id, blocker key, evidence source,
result `systemic-blocked` or `ticket-blocked`, and next owner. Collapse an
unchanged no-op to at most one comment per role per day.

## Blocked After A Fix: Publish, Then Stop

A blocker discovered after a bounded fix is complete does not justify leaving
that fix only on disk. When branch writes and GitHub authentication remain
healthy, the owning builder or responder must:

1. run the smallest focused checks that establish the fix is internally
   coherent;
2. commit only the selected issue or review-response changes;
3. push the normal commit to the already-owned remote branch immediately;
4. verify the remote head equals the local commit;
5. leave a parseable partial handoff on the issue or PR and summarize it on
   GitHub issue #9; and
6. stop without claiming signoff, review readiness, thread resolution, label
   cleanup, merge readiness, or a forward Linear transition.

Use this marker for the partial handoff:

```md
<!-- codex-published-partial
role: builder|responder
linear_issue: HAR-N
pr: <number-or-none>
branch: codex/har-N-short-slug
source_head_sha: <head-before-fix>
published_head_sha: <pushed-fix-head>
blocker_key: <stable-key>
result: pushed_blocked
recorded_at: <timestamp>
-->
```

The prose next to the marker lists the selected signal, changed behavior,
focused checks, checks not run, blocker evidence, and exact next action. A
future run treats `published_head_sha` as recoverable work, not as a successful
builder or responder handoff.

For a ticket blocker, the role must also append the shared
`codex-ticket-blocker` marker. This applies before a PR exists; use `pr: none`
with the pushed branch and head so the janitor can later close the blocker
before making the partial adoptable.

After the blocker is objectively resolved and its matching blocker marker is
closed, the janitor may make the unchanged exact-head partial adoptable. An
open PR returns to the responder with
`status:needs-review-response`; a branch-only partial enters Orphan Branch
Recovery even when the ticket was moved to `Backlog`. The adopting
implementation role owns any remaining broad checks, exact-head signoff, PR
creation or readiness, and normal handoff. Janitor adoption never signs the
commit or claims that it is review-ready. Open-PR adoption uses the parseable
`codex-partial-adoption` schema in `janitor-automation.md`.

This exception is unavailable when the blocker is GitHub authentication,
branch writes, remote divergence, possible secret exposure, failed focused
checks, or uncertainty about change ownership. Preserve the worktree and leave
an honest failure comment instead.

## Normal Publication Order

For implementation roles, use this order:

```text
focused checks -> commit -> push -> broad checks/signoff -> ready handoff
```

Do not hold a validated commit locally while running a long broad gate. Every
later source change repeats the sequence and requires a new exact-head signoff.

## Prompt And Repository Wiring

Repository Markdown is the editable source for automation behavior. Scheduled
prompts and external automation configuration should contain only enough
bootstrap instruction to:

1. check out the repository;
2. read root `AGENTS.md`;
3. read this document, `autonomous-development.md`, and the selected role
   document; and
4. follow the current repository-owned contracts.

Do not copy the full state machine or handoff prose into an external prompt.
That would create a second policy source that cannot be reviewed and changed
through the repository's normal GitHub workflow.

GitHub comments are the durable coordination events emitted by these
repository-owned rules. They are evidence and handoff state, not a substitute
for the rules themselves.
