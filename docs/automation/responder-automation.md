# PR Responder Automation

This document is the operating prompt contract for the Codex PR responder
automation. It should be read together with
`docs/automation/autonomous-development.md`.

The responder's job is to continue work after a builder agent terminates. It
does not pick new issues. It inspects open Codex pull requests, responds to
review comments, failing checks, requested changes, or explicit issue/PR
comments, and pushes focused follow-up commits.

## Source Of Truth

GitHub is the coordination database.

Responder candidates are open pull requests that satisfy at least one of:

- the PR has the `codex` label;
- the PR has the `codex-automation` label.
- the head branch starts with `codex/issue-`.
- the PR has `status:needs-review-response`.

Legacy PRs whose branches start with `codex/` but do not have Codex labels,
`codex/issue-` branch names, or `status:needs-review-response` should be skipped
by default. They predate this protocol and may require human triage before an
automation resumes them.

Prefer PRs with one of these signals:

- requested changes;
- unresolved review threads;
- failed required checks;
- a top-level PR comment asking for changes;
- an issue comment on the linked issue asking for changes;
- `status:needs-review-response`.

Skip PRs whose checks are still pending unless there is an independent review
comment or requested-change signal.

Skip PRs that are too broad to fix safely in one focused follow-up. Comment on
the PR and issue #9 if human judgment is needed.

## Claiming A PR

Before editing, leave a PR lease comment.

Use a one-hour lease by default.

Example:

```md
<!-- codex-pr-lease
agent_id: codex-YYYY-MM-DDTHH-MMZ
host: cs-box
status: claimed
pr: #54
branch: codex/fix-chat-action-permissions
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->

Picked up by Codex responder.

Action signals:
- unresolved review thread about workspace-scoped chat access;
- CI is green.

Plan:
- Reproduce the reviewed code path.
- Patch the narrow access-context bug.
- Run targeted chat/API checks.
```

If another unexpired responder lease exists, skip the PR and update issue #9
with the skip reason.

## Fix Rules

Work on the existing PR branch. Do not create a new issue branch for responder
work.

Rules:

- read the PR body, latest comments, review threads, and linked issue;
- read relevant `AGENTS.md` files and docs before editing;
- fix only the actionable signal selected for the run;
- add or update focused tests when behavior changes;
- do not address unrelated broad cleanup;
- do not force-push unless the existing branch policy explicitly allows it;
- push normal commits to the existing PR branch;
- do not close the issue directly.

If the responder cannot safely proceed, comment on the PR with the blocker,
label the PR or linked issue `status:needs-human` when appropriate, update issue
#9, and stop.

## Verification

Run the verification commands named in the PR body or issue when practical.
Always prefer targeted checks that cover the changed files.

Common examples:

```text
pnpm --filter @repo/<package> test:unit
pnpm --filter @repo/api test:unit -- <module>
pnpm actions:check
pnpm openapi:check
pnpm docs:check
```

If a GitHub Actions check failed, inspect the failing job logs before changing
code when the logs are available.

## Handoff Comment

After pushing updates, leave a PR comment.

Example:

```md
## Responder Handoff

- Signal addressed: unresolved review thread about workspace-scoped access.
- Commits pushed: `<sha>`
- Verification:
  - `pnpm --filter @repo/chat test:unit`
  - `pnpm --filter @repo/api test:unit -- chats`
- Remaining work: waiting for CI.
```

If review threads were resolved through GitHub after the fix, mention that too.

## Labels

When a responder starts, it may add `status:needs-review-response` if the PR or
linked issue does not already carry a status label.

When a responder finishes a fix and the PR is waiting on review or CI, remove
`status:needs-review-response` if no actionable signal remains.

If the PR is blocked by product judgment, credentials, or an unsafe broad
change, add `status:needs-human`.

## Ledger Comment

Every responder run must update issue #9.

Use this format:

```md
## Responder Run

- Host:
- Run id:
- Selected PR:
- Branch:
- Action signals:
- Result:
- Commands run:
- Commits pushed:
- Next action:
```

If no PR is selected, include the candidates checked and skip reasons.

## Completion Test

The responder loop is healthy when a new agent can continue an existing PR using
only GitHub state: PR body, comments, review threads, checks, linked issue, and
issue #9.
