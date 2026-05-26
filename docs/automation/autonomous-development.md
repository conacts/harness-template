# Autonomous Development Automation

This document defines the coordination protocol for Codex automations that pick
up GitHub issues, open pull requests, respond to review feedback, and recover
stale work across multiple hosts.

The system is intentionally simple:

```text
issues define work
branches lock work
pull requests transfer work
comments preserve context
issue #9 records automation runs
```

GitHub is the shared coordination plane. Local host memory may help a runner,
but it is never the source of truth.

## Hosts

`cs-box` is the primary always-on automation host. Local laptop automations may
run as secondary workers, but they must obey the same lock and lease protocol as
`cs-box`.

The protocol must tolerate multiple agents on multiple boxes running at the same
time. A host may only work on an issue after it successfully creates the
deterministic remote branch for that issue.

## Labels

Automation-ready issues use the `codex` label plus one status label.

Status labels:

- `status:ready`: ready for an automation agent to claim.
- `status:claimed`: claimed by an automation agent lease.
- `status:in-pr`: implementation work has an open pull request.
- `status:needs-review-response`: an open PR needs CI, review, or comment work.
- `status:blocked`: blocked by another issue, external state, or missing
  context.
- `status:needs-human`: needs human product or operational judgment.
- `status:stale-claim`: previous automation claim expired or needs recovery.

The builder queue is:

```text
repo:conacts/harness-template is:issue is:open label:codex label:status:ready
```

Do not add broad area labels until the issue volume makes them necessary.

## Branch Locks

Branch creation is the hard lock for issue implementation work.

Use deterministic branches:

```text
codex/issue-N-short-slug
```

Examples:

```text
codex/issue-43-documents-cli
codex/issue-49-trusted-actors
codex/issue-53-product-domain-generator
```

An agent may only mark an issue as claimed after it creates the remote branch.
If the branch already exists, the agent must skip the issue and record the skip
reason in issue #9.

## Issue Protocol

Issues intended for autonomous implementation should include enough information
for a new agent to complete the work without hidden context.

Recommended fields:

```text
Parent:
Blocked by:
Unblocks:
Verification:
```

`Blocked by:` should use GitHub issue references:

```text
Blocked by: #49, #36
```

The builder automation must skip an issue whose blockers are still open.

## Lease Comments

When a builder claims an issue, it must leave a comment with a parseable lease
block and a short human-readable plan.

Example:

```md
<!-- codex-lease
agent_id: codex-2026-05-26T20-00Z
host: cs-box
status: claimed
branch: codex/issue-43-documents-cli
lease_expires_at: 2026-05-26T22:00:00Z
-->

Picked up by Codex.

Plan:
- Add API-backed document CLI commands.
- Keep command output JSON-only.
- Run `pnpm --filter cli test:unit`, `pnpm openapi:check`, and
  `pnpm actions:check`.
```

Lease comments are append-only handoff records. Later agents should read the
latest lease and the latest handoff before continuing.

## Pull Request Protocol

Every Codex implementation PR should include the source issue, verification, and
handoff state.

Example PR body section:

```md
Closes #43

## Agent Handoff

- Issue: #43
- Branch: codex/issue-43-documents-cli
- Host: cs-box
- Status: ready for review

## Verification

- [ ] `pnpm --filter cli test:unit`
- [ ] `pnpm openapi:check`
- [ ] `pnpm actions:check`

## Notes

- Keep follow-up work as linked GitHub issues.
```

When a responder automation updates a PR, it should comment with:

- what it changed;
- which review, CI, or issue signal it responded to;
- which commands it ran;
- whether more work remains.

## Automation Ledger

Issue #9 is the shared durable automation ledger. It should receive run
summaries, not detailed implementation discussion.

Each run should comment with:

- host;
- run id;
- automation kind: builder, responder, janitor, scout, fixer, or planner;
- selected issue or PR, if any;
- skip reasons for close candidates;
- branch or PR lock observed or created;
- files or docs checked;
- commands run;
- result;
- next action.

Detailed work notes belong on the claimed issue or PR.

## Builder Loop

Builder automations pick one ready issue and try to turn it into one PR.
The full builder prompt contract lives in
`docs/automation/builder-automation.md`.

Steps:

1. Query ready issues.
2. Skip issues with open blockers.
3. Skip issues that already have a matching branch or open PR.
4. Create the deterministic remote branch.
5. After branch creation succeeds, add `status:claimed`.
6. Leave an issue lease comment.
7. Implement the issue.
8. Run the issue's verification commands.
9. Push the branch and open a PR.
10. Replace `status:claimed` with `status:in-pr`.
11. Comment on the issue with the PR link and handoff.
12. Comment on issue #9 with the run summary.

Builder automations should implement one issue per run.

## Responder Loop

Responder automations continue work after the original builder agent terminates.
The full responder prompt contract lives in
`docs/automation/responder-automation.md`.

Steps:

1. Query open Codex PRs.
2. Detect failed checks, requested changes, review comments, or issue comments
   requiring action.
3. Claim the PR with a lease comment.
4. Apply focused fixes.
5. Run relevant verification commands.
6. Push updates to the existing branch.
7. Leave a PR handoff comment.
8. Update issue #9.

Responder automations should fix one PR per run.

## Janitor Loop

Janitor automations recover abandoned claims.
The full janitor prompt contract lives in
`docs/automation/janitor-automation.md`.

Steps:

1. Scan `status:claimed` issues and Codex PR lease comments.
2. Parse lease expiry timestamps.
3. Check for active branches and PRs.
4. Mark expired abandoned work as `status:stale-claim`.
5. Leave recovery instructions on the issue or PR.
6. Update issue #9.

At first, janitors should not delete remote branches automatically. A future
hardening pass can allow deletion only when the branch is equal to `main` or has
no meaningful commits.

## Sequential Work

Use parent issues for sequences. Do not require GitHub Projects before the issue
volume justifies it.

Parent issue example:

```md
## Objective

Build the autonomous development access foundation.

## Sequence

- [ ] #49 trusted actor metadata
- [ ] #36 shared access readers
- [ ] #48 workspace access enforcement
- [ ] #50 deny-path journeys
- [ ] #37 verified access handoff

## Done When

Agents can pick access-related issues without inventing policy wiring from
scratch.
```

Child issue example:

```md
Parent: #60
Blocked by: #49
Unblocks: #36, #48
```

The builder automation should parse `Blocked by:` references and skip the issue
until all blockers are closed.

## Flow

```mermaid
flowchart TD
  subgraph Hosts
    CS["cs-box primary runner"]
    LAP["Laptop optional runner"]
  end

  subgraph GitHub
    ISSUES["Issues: codex + status:ready"]
    BRANCHES["Remote branches: codex/issue-N-slug"]
    COMMENTS["Issue and PR comments"]
    PRS["Pull requests"]
    LEDGER["Issue #9 automation ledger"]
  end

  subgraph Builder
    B1["Query ready issues"]
    B2{"Blockers closed?"}
    B3{"Create remote branch lock"}
    B4["Claim issue and leave lease"]
    B5["Implement and verify"]
    B6["Push and open PR"]
    B7["Move issue to status:in-pr"]
  end

  subgraph Responder
    R1["Query open Codex PRs"]
    R2{"Needs action?"}
    R3["Claim PR with lease"]
    R4["Fix and verify"]
    R5["Push and comment handoff"]
  end

  subgraph Janitor
    J1["Scan claimed work"]
    J2{"Lease expired?"}
    J3["Mark stale and comment recovery"]
  end

  CS --> B1
  LAP --> B1
  CS --> R1
  LAP --> R1
  CS --> J1

  B1 --> ISSUES
  ISSUES --> B2
  B2 -- "no" --> LEDGER
  B2 -- "yes" --> B3
  B3 --> BRANCHES
  B3 -- "exists" --> LEDGER
  B3 -- "created" --> B4
  B4 --> COMMENTS
  B4 --> B5
  B5 --> B6
  B6 --> PRS
  B6 --> B7
  B7 --> COMMENTS
  B7 --> LEDGER

  R1 --> PRS
  PRS --> R2
  R2 -- "no" --> LEDGER
  R2 -- "yes" --> R3
  R3 --> COMMENTS
  R3 --> R4
  R4 --> R5
  R5 --> PRS
  R5 --> LEDGER

  J1 --> ISSUES
  ISSUES --> J2
  J2 -- "no" --> LEDGER
  J2 -- "yes" --> J3
  J3 --> COMMENTS
  J3 --> LEDGER
```

## Completion Standard

This system is complete when:

- a builder can claim one issue and open one PR without duplicate claims;
- a responder can continue a PR after the builder agent terminates;
- stale claims are detected and marked recoverable;
- issue #9 records automation runs from `cs-box`;
- blocked issues are skipped correctly;
- two agents running at the same time cannot claim the same issue.
