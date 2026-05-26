# Stale-Claim Janitor Automation

This document is the operating prompt contract for the Codex stale-claim
janitor automation. It should be read together with
`docs/automation/autonomous-development.md`.

The janitor's job is to recover abandoned automation state. It does not
implement issues and does not fix pull requests.

## Scope

The janitor inspects:

- open issues labeled `codex` and `status:claimed`;
- open issues labeled `codex` and `status:stale-claim`;
- open Codex pull requests with responder lease comments;
- deterministic remote branches matching `codex/issue-*`.

The janitor should update labels and comments only. It should not edit tracked
repository files, create commits, push code, open pull requests, or delete
remote branches.

## Lease Parsing

Issue builder leases use:

```md
<!-- codex-lease
agent_id: ...
host: ...
status: claimed
branch: codex/issue-N-short-slug
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->
```

PR responder leases use:

```md
<!-- codex-pr-lease
agent_id: ...
host: ...
status: claimed
pr: #N
branch: codex/...
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->
```

Use the latest lease comment for the issue or PR. If no parseable lease exists
but the issue is marked `status:claimed`, treat it as a broken claim and comment
with recovery instructions.

## Issue Recovery Rules

For each claimed issue:

1. parse the latest builder lease;
2. check whether the lease has expired;
3. check whether the referenced branch exists;
4. check whether an open PR exists for the issue or branch.

If the lease is not expired, do nothing.

If the lease expired and an open PR exists, move the issue to `status:in-pr` and
comment with the PR link.

If the lease expired and no PR exists, mark the issue `status:stale-claim`,
remove `status:claimed`, and comment with:

- expired lease metadata;
- branch existence;
- whether the branch appears recoverable;
- recommended next action for the next builder.

Do not delete branches automatically. A future janitor hardening pass may allow
branch deletion only when the branch is equal to `main` or has no meaningful
commits.

## PR Recovery Rules

For each open Codex PR with a responder lease:

1. parse the latest responder lease;
2. check whether the lease has expired;
3. inspect whether the PR still has failed checks, requested changes, or
   unresolved review threads.

If the lease is expired and actionable signals remain, add
`status:needs-review-response` to the PR and comment that the responder lease is
stale.

If the lease is expired and no actionable signal remains, comment on issue #9
only. Do not churn PR comments.

## Ledger Comment

Every janitor run must update issue #9.

Use this format:

```md
## Janitor Run

- Host:
- Run id:
- Claimed issues checked:
- PR leases checked:
- Stale claims marked:
- Issues moved to `status:in-pr`:
- PRs marked `status:needs-review-response`:
- Branches observed:
- Result:
- Next action:
```

If nothing is stale, say so explicitly.

## Completion Test

The janitor loop is healthy when expired issue claims become recoverable without
human inspection and PRs with abandoned responder work re-enter the responder
queue.
