# Linear Workflow

Linear is the default backlog system for harness development once the Linear
team exists. GitHub remains the code review, signed commit-status, and merge
surface. Do not use chat history as the backlog.

## Default Team

Use Linear team key `HAR` for this repository.

The team must be created in Linear before agents create issues. If `HAR` is not
available, stop and ask for the correct team key instead of creating issues in a
nearby team.

## Initial Setup

After the `HAR` team exists, create the reusable labels below before bulk
triage. A dedicated project is optional; if one is useful, start with a boring
project such as `Harness Template Hardening`.

Do not block normal development on perfect Linear configuration. The important
contract is that issue ids, labels, and priority are consistent enough for
agents to search and pick work predictably.

## What Belongs In Linear

Use Linear for:

- package hardening tasks;
- architecture cleanup;
- generator improvements;
- missing test coverage;
- follow-up items from code reviews;
- product workflow slices;
- automation-generated review findings.

Use `docs/harness/hardening-queue.md` for short-lived queue summaries when a
review pass validates many findings and opens multiple Linear issues at once.
Linear remains the source of truth for active status and ownership.

Use GitHub issues only for public/open-source bug reports, external
contributors, or workflows that must stay close to repository-hosted
discussion. If an item is tracked in Linear, link it from the PR rather than
duplicating the same backlog item in GitHub.

## Migrated GitHub Issues

GitHub issues migrated into Linear remain open until the implementation PR
lands. Do not close migrated GitHub issues by hand as part of migration cleanup.

When a Linear issue references an original GitHub issue, the implementation PR
body must include both:

- the Linear issue link or id;
- a GitHub closing keyword for the original issue, such as `Closes #123` or
  `Closes conacts/harness-template#123`.

Use the full `owner/repo#number` form when the PR might be opened from a fork or
when the reference could be ambiguous. GitHub closes the issue when the PR is
merged into the default branch; closing an unmerged PR does not close the issue.

## Issue Shape

Every issue should be small enough for one branch and one reviewable PR.

Use titles like:

```txt
[storage] Guard lifecycle transitions by expected status
[actions] Enforce public API coverage by visibility
[journeys] Add agent export tool e2e flow
```

Descriptions should include:

- context: why this matters;
- scope: files/packages likely involved;
- acceptance criteria: observable outcomes;
- verification: commands or journeys to run;
- docs: any docs that must change with the implementation;
- references: PRs, review comments, logs, or code links.

Prefer this template:

```md
## Context

## Scope

## Acceptance Criteria

- [ ] TODO

## Verification

- [ ] TODO

## References
```

## Labels

Keep labels boring and searchable:

- `type:bug`
- `type:feature`
- `type:cleanup`
- `type:docs`
- `type:test`
- `area:actions`
- `area:agents`
- `area:api`
- `area:auth`
- `area:chat`
- `area:documents`
- `area:evidence`
- `area:exports`
- `area:generators`
- `area:journeys`
- `area:payments`
- `area:storage`
- `source:automation`
- `source:review`

Create new labels only when they will be reused.

## Priorities

Use priority to reflect risk, not preference:

- `Urgent`: data loss, tenant isolation, security, broken deploys.
- `High`: incorrect durable state, missing audit, blocked product path.
- `Medium`: important hardening, known correctness gap, useful DX improvement.
- `Low`: cleanup, documentation, polish.

## Status Flow

Use the team's normal Linear statuses, but keep this semantic flow:

```txt
Triage -> Backlog -> Ready/Todo -> In Progress -> In Review -> Done
```

For the current `HAR` team, `Todo` is the automation-ready state. Keep work in
`Backlog` when it still needs triage, a human decision, external access, or a
blocker relation to finish. Use `Blocked` only if the team adds that state.

## Branches And Commits

When working from a Linear issue:

- branch: `codex/har-123-short-slug`;
- commits: include `HAR-123` when useful, especially for multi-commit branches;
- PR title: start with the issue id when the PR maps to one issue;
- PR body: link the Linear issue, list verification, and include the GitHub
  closing keyword when the Linear issue was migrated from GitHub.
- handoff: push the exact branch commit, run `pnpm signoff:ci`, and record that
  SHA before moving implementation work to `In Review`.

Do not bundle unrelated Linear issues into one branch unless the issues are
explicitly linked and the PR description explains why they land together.

## Automation Reviews

Automated code reviews should create Linear issues, not push fixes by default.
This avoids merge conflicts and keeps humans in control of priority.

The automation issue should include:

- package or app reviewed;
- why that target was selected;
- concrete finding with file references;
- severity and suggested priority;
- reproduction or verification commands;
- suggested fix direction;
- whether the finding is speculative or confirmed.

Automation-created issues should start in `Backlog` with `source:automation`
unless a human explicitly marks them ready. They become implementation work only
after a human or agent moves them to `Todo` or explicitly asks an agent to fix
them.

## Picking Work

Agents should choose work in this order unless directed otherwise:

1. assigned issues;
2. `Todo` high-priority issues in `HAR`;
3. issues that unblock active PRs;
4. recently created automation findings with clear reproduction;
5. backlog cleanup that improves the generator, test, action, or journey
   contract.

Before implementing, read the issue, inspect the current code, and confirm the
finding is still valid. Close or comment on stale issues rather than carrying
obsolete work forward.
