# Autonomous Development Automation

This document defines the coordination protocol for Codex automations that pick
up Linear issues, open pull requests, respond to review feedback, and recover
stale work across multiple hosts.

The system is intentionally simple:

```text
Linear issues define work
branches lock work
pull requests transfer work
comments preserve context
GitHub issue #9 records automation runs
```

Linear is the shared backlog and issue-status plane. GitHub is the shared pull
request, signed commit-status, branch, and ledger plane. Local host memory may
help a runner, but it is never the source of truth.

## Hosts

`cs-box` is the primary always-on automation host. Local laptop automations may
run as secondary workers, but they must obey the same lock and lease protocol as
`cs-box`.

The protocol must tolerate multiple agents on multiple boxes running at the
same time. A host may only work on a Linear issue after it successfully creates
the deterministic remote branch for that issue.

## Linear Statuses

Automation-ready work lives in Linear team `HAR`.

Use the team statuses this way:

- `Backlog`: not automation-ready yet; use for blocked, speculative,
  human-decision, or future work.
- `Todo`: ready for a builder automation to claim.
- `In Progress`: claimed by a builder automation lease or actively being
  implemented.
- `In Review`: implementation has an open pull request.
- `Done`: merged or otherwise completed.
- `Canceled` and `Duplicate`: terminal states that automations skip.

If the team adds a dedicated `Blocked` state later, use it for blocked work.
Until then, keep blocked work in `Backlog` and encode dependencies with Linear
relations.

GitHub issue status labels are historical for migrated issues. Builders should
not use them as the queue. Responders may use GitHub PR labels, such as
`status:needs-review-response`, when those labels describe PR state.

## Queue

The builder queue is:

```text
Linear team HAR, state Todo
```

Builders should prefer assigned issues first, then higher priority issues, then
older issues within the same priority.

Before enabling unattended builders, humans should move non-automatable issues
to `Backlog`. Product decisions, credential work, platform decisions, and
speculative "evaluate later" issues should not sit in `Todo`.

## Branch Locks

Branch creation is the hard lock for implementation work.

Use deterministic branches:

```text
codex/har-N-short-slug
```

Examples:

```text
codex/har-28-api-operation-helpers
codex/har-33-verified-access-handoff
codex/har-38-chat-resource-ownership
```

An agent may only mark a Linear issue as claimed after it creates the remote
branch. If the branch already exists, the agent must skip the issue and record
the skip reason in GitHub issue #9.

## Issue Protocol

Issues intended for autonomous implementation should include enough information
for a new agent to complete the work without hidden context.

Use the issue shape from `docs/harness/linear.md`:

```md
## Context

## Scope

## Acceptance Criteria

- [ ] TODO

## Verification

- [ ] TODO

## References
```

Use Linear `blockedBy` and `blocks` relations for dependencies. The builder
automation must skip an issue whose blockers are not done.

For migrated GitHub issues, keep the original GitHub issue link in
`## References`. Implementation PRs must include the migrated GitHub closeout
token, for example:

```md
Closes conacts/harness-template#74
```

GitHub will close the historical issue when the PR is merged into `main`.
Automations must not close migrated GitHub issues by hand.

## Lease Comments

When a builder claims a Linear issue, it must leave a comment with a parseable
lease block and a short human-readable plan.

Example:

```md
<!-- codex-lease
agent_id: codex-2026-05-26T20-00Z
host: cs-box
status: claimed
issue: HAR-28
branch: codex/har-28-api-operation-helpers
lease_expires_at: 2026-05-26T22:00:00Z
-->

Picked up by Codex.

Plan:
- Extend API operation helpers for the remaining CLI domains.
- Preserve JSON output and API error body behavior.
- Run `pnpm --filter @repo/api-client test:unit`, `pnpm --filter cli test:unit`,
  and `pnpm openapi:check`.
```

Lease comments are append-only handoff records. Later agents should read the
latest lease and the latest handoff before continuing.

## Pull Request Protocol

Every Codex implementation PR should include the Linear issue, verification,
the exact signed commit, and handoff state. Read
[`../harness/signoff.md`](../harness/signoff.md) before changing this protocol.

Example PR body section:

```md
## Linked Work

- Linear: HAR-28
- GitHub closeout: Closes conacts/harness-template#74

## Agent Handoff

- Linear issue: HAR-28
- Branch: codex/har-28-api-operation-helpers
- Host: cs-box
- Status: ready for review

## Verification

- [ ] `pnpm signoff:ci` for the exact pushed commit
- [ ] `pnpm --filter @repo/api-client test:unit`
- [ ] `pnpm --filter cli test:unit`
- [ ] `pnpm openapi:check`

## Notes

- Keep follow-up work as linked Linear issues.
```

When a responder automation updates a PR, it should comment with:

- what it changed;
- which review, CI, PR, or Linear issue signal it responded to;
- which commands it ran;
- whether more work remains.

## Automation Ledger

GitHub issue #9 is the shared durable automation ledger. It should receive run
summaries, not detailed implementation discussion.

Each run should comment with:

- host;
- run id;
- automation kind: builder, responder, janitor, scout, fixer, or planner;
- selected Linear issue or PR, if any;
- skip reasons for close candidates;
- branch or PR lock observed or created;
- files or docs checked;
- commands run;
- result;
- next action.

Detailed work notes belong on the Linear issue or PR.

## Builder Loop

Builder automations pick one ready Linear issue and try to turn it into one PR.
The full builder prompt contract lives in
`docs/automation/builder-automation.md`.

Steps:

1. Query Linear `HAR` issues in `Todo`.
2. Skip issues with open blockers or human-decision signals.
3. Skip issues that already have a matching branch or open PR.
4. Create the deterministic remote branch.
5. After branch creation succeeds, move the Linear issue to `In Progress`.
6. Leave a Linear issue lease comment.
7. Implement the issue.
8. Run the issue's targeted verification commands.
9. Push the branch.
10. Run `pnpm signoff:ci` against the exact pushed commit.
11. Open a PR and move the Linear issue to `In Review`.
12. Comment on the Linear issue with the PR link, signed SHA, and handoff.
13. Comment on GitHub issue #9 with the run summary.

Builder automations should implement one issue per run.

## Responder Loop

Responder automations continue work after the original builder agent terminates.
The full responder prompt contract lives in
`docs/automation/responder-automation.md`.

Steps:

1. Query open Codex PRs.
2. Resolve the linked Linear issue from the PR title, body, branch, or comments.
3. Detect failed checks, requested changes, review comments, PR comments, or
   Linear issue comments requiring action.
4. Claim the PR with a GitHub PR lease comment.
5. Apply focused fixes.
6. Run relevant targeted verification commands.
7. Push updates to the existing branch.
8. Run `pnpm signoff:ci` against the new exact pushed commit.
9. Leave a PR handoff comment and a Linear comment when status or scope changed.
10. Update GitHub issue #9.

Responder automations should fix one PR per run.

## Janitor Loop

Janitor automations recover abandoned claims.
The full janitor prompt contract lives in
`docs/automation/janitor-automation.md`.

Steps:

1. Scan Linear `In Progress` issues and Codex PR lease comments.
2. Parse lease expiry timestamps.
3. Check for active `codex/har-*` branches and PRs.
4. Move expired claims with no branch or PR back to `Todo`.
5. Move expired claims with an open PR to `In Review`.
6. Move issues with merged PRs to `Done`.
7. Comment with recovery instructions when a stale branch needs human handling.
8. Update GitHub issue #9.

At first, janitors should not delete remote branches automatically. A future
hardening pass can allow deletion only when the branch is equal to `main` or has
no meaningful commits.

## Sequential Work

Use Linear parent issues and issue relations for sequences. Do not require
GitHub Projects before the issue volume justifies it.

Illustrative parent issue example (the identifiers are intentionally
nonexistent so this protocol does not imply current backlog status):

```md
## Objective

Close a durable capability before publishing its source pack.

## Sequence

- [ ] HAR-101 classify the public boundary
- [ ] HAR-102 implement minimum-permission checks
- [ ] HAR-103 prove the allow and deny journeys

## Done When

The capability has explicit policy and journey proof before distribution.
```

Child issue relationship example:

```md
Parent: HAR-100
Blocked by: HAR-101
Blocks: HAR-103
```

The builder automation should read Linear relations and skip the issue until all
blockers are done.

## Flow

```mermaid
flowchart TD
  subgraph Hosts
    CS["cs-box primary runner"]
    LAP["Laptop optional runner"]
  end

  subgraph Linear
    ISSUES["HAR issues in Todo"]
    STATES["Issue states"]
    LCOMMENTS["Issue comments and leases"]
    RELATIONS["Issue relations"]
  end

  subgraph GitHub
    BRANCHES["Remote branches: codex/har-N-slug"]
    PRS["Pull requests"]
    PCOMMENTS["PR comments and leases"]
    LEDGER["Issue #9 automation ledger"]
  end

  subgraph Builder
    B1["Query Todo issues"]
    B2{"Blockers done and automatable?"}
    B3{"Create remote branch lock"}
    B4["Move issue to In Progress and leave lease"]
    B5["Implement and verify"]
    B6["Push and open PR"]
    B7["Move issue to In Review"]
  end

  subgraph Responder
    R1["Query open Codex PRs"]
    R2{"Needs action?"}
    R3["Claim PR with lease"]
    R4["Fix and verify"]
    R5["Push and comment handoff"]
  end

  subgraph Janitor
    J1["Scan Linear and PR leases"]
    J2{"Lease expired?"}
    J3["Recover state and comment"]
  end

  CS --> B1
  LAP --> B1
  CS --> R1
  LAP --> R1
  CS --> J1

  B1 --> ISSUES
  ISSUES --> RELATIONS
  RELATIONS --> B2
  B2 -- "no" --> LEDGER
  B2 -- "yes" --> B3
  B3 --> BRANCHES
  B3 -- "exists" --> LEDGER
  B3 -- "created" --> B4
  B4 --> STATES
  B4 --> LCOMMENTS
  B4 --> B5
  B5 --> B6
  B6 --> PRS
  B6 --> B7
  B7 --> STATES
  B7 --> LCOMMENTS
  B7 --> LEDGER

  R1 --> PRS
  PRS --> R2
  R2 -- "no" --> LEDGER
  R2 -- "yes" --> R3
  R3 --> PCOMMENTS
  R3 --> R4
  R4 --> R5
  R5 --> PRS
  R5 --> LCOMMENTS
  R5 --> LEDGER

  J1 --> ISSUES
  J1 --> PRS
  ISSUES --> J2
  PRS --> J2
  J2 -- "no" --> LEDGER
  J2 -- "yes" --> J3
  J3 --> STATES
  J3 --> LCOMMENTS
  J3 --> PCOMMENTS
  J3 --> LEDGER
```

## Completion Standard

This system is complete when:

- a builder can claim one Linear issue and open one PR without duplicate claims;
- a responder can continue a PR after the builder agent terminates;
- stale Linear claims are detected and marked recoverable;
- merged PRs move their Linear issues to `Done`;
- GitHub issue #9 records automation runs from `cs-box`;
- blocked Linear issues are skipped correctly;
- two agents running at the same time cannot claim the same Linear issue.
