# Builder Automation

This document is the operating prompt contract for the Codex builder
automation. It should be read together with
`docs/automation/autonomous-development.md` and `docs/harness/linear.md`.

The builder's job is to pick exactly one ready Linear issue from team `HAR`,
acquire the branch lock, implement the issue, verify it, push and sign the exact
branch commit, and open a pull request.

## Source Of Truth

Linear is the backlog and claim database. GitHub remains the pull request,
signed commit-status, and automation ledger surface. Do not rely on local
memory to decide that work is available or claimed.

Use Linear team `HAR` and select from issues in state `Todo`.

Select the highest-risk ready issue first:

1. assigned issues for the running agent or host, if assignment is available;
2. `Urgent` or `High` priority `Todo` issues;
3. older `Medium` priority `Todo` issues;
4. `Low` priority cleanup only when no higher-risk ready work exists.

Do not select:

- issues outside team `HAR`;
- issues in `Backlog`, `In Progress`, `In Review`, `Done`, `Canceled`, or
  `Duplicate`;
- issues with unresolved Linear blockers;
- issues whose description or latest comments say the next step is a human
  product, credential, or platform decision;
- speculative issues that describe a future decision threshold rather than
  implementation scope;
- `apps/app` work unless the issue explicitly says it is automation-ready;
- issues already covered by an open pull request or an existing deterministic
  branch;
- issues that cannot be completed with repo-local commands.

If a non-automatable issue is accidentally in `Todo`, comment with the skip
reason, move it back to `Backlog`, and record the skip in GitHub issue #9.

## Locking

Create the deterministic remote branch before marking the Linear issue claimed.

Branch format:

```text
codex/har-N-short-slug
```

Examples:

```text
codex/har-28-api-operation-helpers
codex/har-33-verified-access-handoff
codex/har-38-chat-resource-ownership
```

If the branch already exists, skip the issue. Do not comment as if it was
claimed. Record the branch collision in GitHub issue #9.

If an open pull request already references the Linear issue or uses the
deterministic branch, move the Linear issue to `In Review`, comment with the PR
link, and record the recovery in GitHub issue #9.

## Claim

After the branch is created successfully:

1. move the Linear issue from `Todo` to `In Progress`;
2. leave a lease comment on the Linear issue.

Use a two-hour lease by default.

Lease comment:

```md
<!-- codex-lease
agent_id: codex-YYYY-MM-DDTHH-MMZ
host: <host>
status: claimed
issue: HAR-N
branch: codex/har-N-short-slug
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

- read root `AGENTS.md`, `docs/harness/linear.md`, and relevant package
  `AGENTS.md` files before editing;
- keep the diff scoped to the selected Linear issue;
- use existing package patterns;
- add or update focused tests;
- do not redesign adjacent systems;
- if an adjacent finding appears, open or update a Linear follow-up issue
  rather than broadening the pull request;
- do not close the Linear issue or any migrated GitHub issue directly;
- stage only intended files;
- commit tersely;
- push the branch;
- run `pnpm signoff:ci` against the exact pushed commit before opening the PR.

If the issue becomes unsafe or unclear after claiming, comment on the Linear
issue, move it to `Backlog` unless the team has a more specific blocked status,
update GitHub issue #9, and stop.

## Verification

Run the verification commands named in the Linear issue when practical. If a
command is blocked by environment requirements, run the nearest targeted
non-blocked checks and report the blocker in the pull request body.

For most implementation issues, also run the relevant subset of:

```text
pnpm docs:check
pnpm actions:check
pnpm openapi:check
pnpm architecture:check
```

Only run broad verification when the change scope justifies the cost.
`pnpm signoff:ci` is still required after push because it runs the canonical
fast gate and publishes `signoff/ci` for that SHA. Never use a force-signoff
path.

## Pull Request

Open a ready-for-review pull request against `main`.

Title format:

```text
HAR-N <imperative summary>
```

The body must include:

```md
## Linked Work

- Linear: HAR-N
- GitHub closeout: Closes conacts/harness-template#M

## Summary

- ...

## Verification

- [x] `pnpm signoff:ci` on `<sha>`
- [x] `...`
- [ ] `...` - not run because ...

## Agent Handoff

- Linear issue: HAR-N
- Branch: codex/har-N-short-slug
- Host: <host>
- Status: ready for review

## Follow-up issues

- None.
```

Use the GitHub closeout line only when the Linear issue was migrated from a
GitHub issue or explicitly references one as the implementation source. Use the
full `conacts/harness-template#M` form so GitHub auto-closes the historical
issue when the PR is merged into `main`.

After opening the pull request:

1. move the Linear issue from `In Progress` to `In Review`;
2. comment on the Linear issue with the pull request link and a short handoff;
3. comment on GitHub issue #9 with the run summary.

## Ledger Comment

Every run must update GitHub issue #9, even if no issue was claimed.

Use this format:

```md
## Builder Run

- Host:
- Run id:
- Selected Linear issue:
- Branch:
- Result:
- Skip reasons:
- Commands run:
- Pull request:
- Next action:
```

## Failure Handling

If the automation fails before claiming a Linear issue, only update GitHub issue
#9.

If it fails after claiming an issue:

1. leave a comment on the Linear issue with what happened;
2. keep or change the Linear state based on recoverability:
   - keep `In Progress` if another agent can continue before lease expiry;
   - move to `Backlog` when a real blocker, human decision, or unsafe broad
     change prevents automation from continuing;
   - move back to `Todo` only when no branch, PR, or partial work needs
     recovery;
3. update GitHub issue #9.

Do not delete remote branches automatically.

## Completion Test

The builder loop is healthy when two agents can run at the same time and only
one can claim a given Linear issue because only one can create the deterministic
remote branch.
