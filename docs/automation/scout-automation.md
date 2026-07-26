# Maintenance Scout Automation

The scout performs one bounded, read-only maintenance review and creates or
refreshes evidence in Linear `Backlog`. It never implements findings or promotes
them to `Todo`.

Read this with
[`autonomous-development.md`](./autonomous-development.md),
[`program-control.md`](./program-control.md),
[`../harness/linear.md`](../harness/linear.md), and the relevant package
contracts.

## Preflight And Selection

Follow the common preflight and systemic circuit-breaker protocol. A matching
open breaker makes the run a no-op.

Search Linear with `limit <= 25` only after a concrete finding has been
reproduced. Do not scan the Linear backlog to choose the code area or during a
no-finding run.

Select exactly one package or application using current risk, recent churn,
least-recently-reviewed ledger evidence, open Linear work, and durable-state or
authorization impact. Prefer high-risk API, auth, DB, storage, documents,
evidence, exports, AI, chat, agents, payments, workspaces, harness, generated
artifacts, and delivery infrastructure without reviewing the same area by habit.
When a release program is active, prefer surfaces on its terminal dependency
path unless a security, tenant-isolation, durable-data, or delivery risk
justifies looking elsewhere.

Run the implementation-finding scout Monday, Wednesday, and Friday. Friday is
portfolio-aware: it first checks whether the weekly finding budget or backlog
pressure should make the run a no-new-issue review. Security, tenant-isolation,
or durable-data risks may override the budget but must say why.

The scout may install dependencies and derive ignored local runtime state for
verification. It must not edit tracked files, create a branch, commit, push, or
open a pull request.

## Review

Read current source, tests, repository contracts, recent PRs, and related
Linear issues. Look for concrete:

- authorization or tenant-isolation gaps;
- invalid lifecycle transitions, transaction splits, or audit drift;
- provider, queue, workflow, or storage failure gaps;
- stale generated artifacts or distribution manifests;
- missing deterministic tests or browser/journey proof;
- placeholder behavior presented as complete; and
- automation or harness contract drift.

Use supported setup and diagnostics. Do not treat optional preview failures or
old review prose as current findings without reproduction.

## Linear Output

Search for an existing issue before creating one. If it already covers the
finding, add fresh dated evidence rather than duplicating it.

The normal creation budget is at most three new scout issues per calendar week
and at most one open scout finding for the same target area. An existing issue
refresh, a no-finding result, or a finding intentionally suppressed because of
queue pressure is a successful run. The scout must not manufacture work to use
the budget.

New findings:

- start in `Backlog`;
- are not added to an active release by the scout; planning must explicitly
  admit the finding and connect it to the terminal graph;
- use `source:automation` plus the closest type and area labels;
- name the reviewed target, reproduction, severity, impact, evidence, likely
  owner, and suggested verification;
- distinguish confirmed behavior from a hypothesis; and
- never promote themselves to `Todo`.

The janitor/promoter or a human must revalidate the full Ready Contract before
implementation.

If no actionable finding exists, record the target, why it was selected, and
what was checked. Collapse unchanged no-finding ledger entries to at most one
per target per day.

## Completion Test

The scout is healthy when it produces few, current, evidence-backed findings,
refreshes existing issues instead of duplicating them, and cannot change source
or place speculative work in the builder queue.
