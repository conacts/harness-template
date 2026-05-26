# Builder Automation

This document is the operating prompt contract for the Codex builder
automation. It should be read together with
`docs/automation/autonomous-development.md`.

The builder's job is to pick exactly one ready GitHub issue, acquire the branch
lock, implement the issue, verify it, push a branch, and open a pull request.

## Source Of Truth

GitHub is the coordination database. Do not rely on local memory to decide that
work is available or claimed.

Use:

```text
repo:conacts/harness-template is:issue is:open label:codex label:status:ready
```

Select the oldest ready issue that is not blocked and does not already have a
matching open pull request or remote branch.

Do not select:

- issue #9, the automation ledger;
- issues without `status:ready`;
- issues with `status:claimed`, `status:in-pr`, `status:blocked`,
  `status:needs-human`, or `status:stale-claim`;
- `apps/app` work unless the issue explicitly says it is automation-ready;
- issues whose `Blocked by:` references are still open;
- issues already covered by an open pull request;
- issues that cannot be completed with repo-local commands.

## Locking

Create the deterministic remote branch before marking the issue claimed.

Branch format:

```text
codex/issue-N-short-slug
```

Examples:

```text
codex/issue-43-documents-cli
codex/issue-49-trusted-actors
codex/issue-53-product-domain-generator
```

If the branch already exists, skip the issue. Do not comment on the issue as if
it was claimed. Record the skip in issue #9.

## Claim

After the branch is created successfully:

1. remove `status:ready`;
2. add `status:claimed`;
3. leave a lease comment on the issue.

Use a two-hour lease by default.

Lease comment:

```md
<!-- codex-lease
agent_id: codex-YYYY-MM-DDTHH-MMZ
host: <host>
status: claimed
branch: codex/issue-N-short-slug
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->

Picked up by Codex.

Plan:
- ...

Expected verification:
- `...`
```

The visible plan should be short and concrete. It should tell future agents what
the current agent intends to do.

## Implementation

Work in the selected issue branch only.

Rules:

- read root `AGENTS.md` and relevant package `AGENTS.md` files before editing;
- keep the diff scoped to the selected issue;
- use existing package patterns;
- add or update focused tests;
- do not redesign adjacent systems;
- if an adjacent finding appears, open or update a follow-up issue rather than
  broadening the pull request;
- do not close the issue directly;
- stage only intended files;
- commit tersely;
- push the branch.

If the issue becomes unsafe or unclear after claiming, comment on the issue,
replace `status:claimed` with `status:blocked` or `status:needs-human`, update
issue #9, and stop.

## Verification

Run the verification commands named in the issue when practical. If a command is
blocked by environment requirements, run the nearest targeted non-blocked checks
and report the blocker in the pull request body.

For most implementation issues, also run the relevant subset of:

```text
pnpm docs:check
pnpm actions:check
pnpm openapi:check
pnpm architecture:check
```

Only run broad verification when the change scope justifies the cost.

## Pull Request

Open a ready-for-review pull request against `main`.

Title format:

```text
[codex] <imperative summary>
```

The body must include:

```md
Closes #N

## Summary

- ...

## Verification

- [x] `...`
- [ ] `...` - not run because ...

## Agent Handoff

- Issue: #N
- Branch: codex/issue-N-short-slug
- Host: <host>
- Status: ready for review

## Follow-up issues

- None.
```

After opening the pull request:

1. remove `status:claimed`;
2. add `status:in-pr`;
3. comment on the issue with the pull request link and a short handoff;
4. comment on issue #9 with the run summary.

## Ledger Comment

Every run must update issue #9, even if no issue was claimed.

Use this format:

```md
## Builder Run

- Host:
- Run id:
- Selected issue:
- Branch:
- Result:
- Skip reasons:
- Commands run:
- Pull request:
- Next action:
```

## Failure Handling

If the automation fails before claiming an issue, only update issue #9.

If it fails after claiming an issue:

1. leave a comment on the issue with what happened;
2. keep or replace labels based on recoverability:
   - keep `status:claimed` if another agent can continue before lease expiry;
   - use `status:blocked` for real blockers;
   - use `status:needs-human` for product or credential decisions;
3. update issue #9.

Do not delete remote branches automatically.

## Completion Test

The builder loop is healthy when two agents can run at the same time and only
one can claim a given issue because only one can create the deterministic remote
branch.
