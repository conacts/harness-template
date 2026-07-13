# PR Responder Automation

This document is the operating prompt contract for the Codex PR responder
automation. It should be read together with
`docs/automation/autonomous-development.md` and `docs/harness/linear.md`.

The responder's job is to continue work after a builder agent terminates. It
does not pick new backlog work. It inspects open Codex pull requests, responds
to review comments, failing checks, requested changes, or explicit PR/Linear
comments, and pushes focused follow-up commits.

## Source Of Truth

GitHub is the pull request and signed commit-status surface. Linear is the
backlog, issue status, and implementation context surface.

Responder candidates are open pull requests that satisfy at least one of:

- the PR has the `codex` label;
- the PR has the `codex-automation` label;
- the head branch starts with `codex/har-`;
- the PR title or body references a `HAR-N` issue;
- the PR has `status:needs-review-response`.

Legacy PRs whose branches start with `codex/issue-` should be skipped by
default unless a human explicitly asks the responder to finish them. They predate
the Linear-backed protocol and may require manual triage.

Before editing, resolve the linked Linear issue from the PR title, body, branch,
or comments. If no Linear issue can be resolved, skip the PR and record the skip
in GitHub issue #9.

Prefer PRs with one of these signals:

- requested changes;
- unresolved review threads;
- failed required checks;
- a top-level PR comment asking for changes;
- a Linear issue comment asking for changes;
- `status:needs-review-response`.

Skip PRs whose checks are still pending unless there is an independent review
comment or requested-change signal.

Skip PRs that are too broad to fix safely in one focused follow-up. Comment on
the PR and Linear issue, then update GitHub issue #9.

## Claiming A PR

Before editing, leave a PR lease comment on GitHub.

Use a one-hour lease by default.

Example:

```md
<!-- codex-pr-lease
agent_id: codex-YYYY-MM-DDTHH-MMZ
host: cs-box
status: claimed
pr: #54
linear_issue: HAR-38
branch: codex/har-38-chat-resource-ownership
lease_expires_at: YYYY-MM-DDTHH:MM:SSZ
-->

Picked up by Codex responder.

Action signals:
- unresolved review thread about workspace-scoped chat access;
- `signoff/ci` is green for the current head.

Plan:
- Reproduce the reviewed code path.
- Patch the narrow access-context bug.
- Run targeted chat/API checks.
```

If another unexpired responder lease exists, skip the PR and update GitHub issue
#9 with the skip reason.

## Fix Rules

Work on the existing PR branch. Do not create a new issue branch for responder
work.

Rules:

- read the PR body, latest comments, review threads, checks, and linked Linear
  issue;
- read relevant `AGENTS.md` files and docs before editing;
- fix only the actionable signal selected for the run;
- add or update focused tests when behavior changes;
- do not address unrelated broad cleanup;
- do not force-push unless the existing branch policy explicitly allows it;
- push normal commits to the existing PR branch;
- do not close the Linear issue or any migrated GitHub issue directly.

If the responder cannot safely proceed, comment on the PR and Linear issue with
the blocker, add `status:needs-review-response` to the PR only when more PR
work is actually needed, update GitHub issue #9, and stop.

## Verification

Run the verification commands named in the PR body or Linear issue when
practical. Always prefer targeted checks that cover the changed files.

Common examples:

```text
pnpm --filter @repo/<package> test:unit
pnpm --filter @repo/api test:unit -- <module>
pnpm actions:check
pnpm openapi:check
pnpm docs:check
```

After pushing the response commit, run `pnpm signoff:ci`. A prior commit's
status does not apply to the new SHA. If the optional manual cloud parity run
failed, inspect its logs before changing code when the logs are available.

## Handoff Comment

After pushing updates, leave a PR comment.

Example:

```md
## Responder Handoff

- Linear issue: HAR-38
- Signal addressed: unresolved review thread about workspace-scoped access.
- Commits pushed: `<sha>`
- Signoff: `signoff/ci` success on `<sha>`
- Verification:
  - `pnpm --filter @repo/chat test:unit`
  - `pnpm --filter @repo/api test:unit -- chats`
- Remaining work: waiting for review.
```

Also leave a concise Linear issue comment when the issue status, blocker, or
remaining implementation scope changed. Avoid duplicating routine PR details in
Linear when the PR handoff comment already captures them.

If review threads were resolved through GitHub after the fix, mention that too.

## Labels And Status

The responder may add or remove GitHub PR labels such as
`status:needs-review-response` when they describe the PR state. It should not
update historical migrated GitHub issue status labels.

Keep the Linear issue in `In Review` while an open PR exists. Move the Linear
issue back to `In Progress` only when the PR is closed without merge and the
same branch still needs implementation work. Move it to `Backlog` when a human
decision or external dependency blocks further automation.

## Ledger Comment

Every responder run must update GitHub issue #9.

Use this format:

```md
## Responder Run

- Host:
- Run id:
- Selected PR:
- Linear issue:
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
only GitHub PR state, exact-SHA signoff state, the linked Linear issue, and
GitHub issue #9.
