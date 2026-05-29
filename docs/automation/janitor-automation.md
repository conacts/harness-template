# Stale-Claim Janitor Automation

This document is the operating prompt contract for the Codex stale-claim
janitor automation. It should be read together with
`docs/automation/autonomous-development.md` and `docs/harness/linear.md`.

The janitor's job is to recover abandoned automation state. It does not
implement issues and does not fix pull requests.

## Scope

The janitor inspects:

- Linear `HAR` issues in `In Progress` with builder lease comments;
- Linear `HAR` issues in `In Review` that reference open or recently closed
  pull requests;
- open Codex pull requests with responder lease comments;
- deterministic remote branches matching `codex/har-*`.

GitHub issue #9 remains the automation ledger.

The janitor should update Linear states, Linear comments, GitHub PR labels, PR
comments, and ledger comments only. It should not edit tracked repository files,
create commits, push code, open pull requests, or delete remote branches.

## Lease Parsing

Builder leases are Linear issue comments:

```md
<!-- codex-lease
agent_id: ...
host: ...
status: claimed
issue: HAR-N
branch: codex/har-N-short-slug
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->
```

PR responder leases are GitHub PR comments:

```md
<!-- codex-pr-lease
agent_id: ...
host: ...
status: claimed
pr: #N
linear_issue: HAR-N
branch: codex/har-N-short-slug
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->
```

Use the latest lease comment for the Linear issue or PR. If no parseable lease
exists but the Linear issue is marked `In Progress`, treat it as a broken claim
and comment with recovery instructions.

## Linear Issue Recovery Rules

For each claimed Linear issue:

1. parse the latest builder lease;
2. check whether the lease has expired;
3. check whether the referenced branch exists;
4. check whether an open PR exists for the Linear issue or branch.

If the lease is not expired, do nothing.

If the lease expired and an open PR exists, move the Linear issue to
`In Review` and comment with the PR link.

If the lease expired, no PR exists, and no deterministic branch exists, move the
Linear issue back to `Todo` and comment with:

- expired lease metadata;
- missing branch/PR observation;
- recommended next action for the next builder.

If the lease expired, no PR exists, and the deterministic branch exists, do not
delete the branch. Comment on the Linear issue with:

- expired lease metadata;
- branch existence;
- whether the branch appears recoverable, if that can be determined cheaply;
- recommended next action for a human or future agent.

Move the issue to `Backlog` when the branch requires human recovery. Move it
back to `Todo` only when the branch is known to be empty, equivalent to `main`,
or otherwise safe for a fresh builder to ignore.

## Pull Request Recovery Rules

For each open Codex PR with a responder lease:

1. parse the latest responder lease;
2. check whether the lease has expired;
3. inspect whether the PR still has failed checks, requested changes, or
   unresolved review threads;
4. resolve the linked Linear issue.

If the lease is expired and actionable signals remain, add
`status:needs-review-response` to the PR and comment that the responder lease is
stale. Keep the Linear issue in `In Review`.

If the lease is expired and no actionable signal remains, comment on GitHub
issue #9 only. Do not churn PR comments.

For Linear issues in `In Review`, reconcile the linked PR:

- if the PR is open, keep `In Review`;
- if the PR merged, move the Linear issue to `Done`;
- if the PR closed without merge, comment on the Linear issue and move it to
  `Todo` when the work is still clear and automatable, or `Backlog` when human
  judgment is needed.

## Ledger Comment

Every janitor run must update GitHub issue #9.

Use this format:

```md
## Janitor Run

- Host:
- Run id:
- Linear issues checked:
- PR leases checked:
- Stale claims marked:
- Issues moved to `Todo`:
- Issues moved to `In Review`:
- Issues moved to `Done`:
- PRs marked `status:needs-review-response`:
- Branches observed:
- Result:
- Next action:
```

If nothing is stale, say so explicitly.

## Completion Test

The janitor loop is healthy when expired Linear claims become recoverable
without human inspection, merged PRs mark Linear issues done, and PRs with
abandoned responder work re-enter the responder queue.
