# Linear Workflow

Linear team `HAR` is the live delivery source of truth for this repository.
GitHub remains the code-review, exact-SHA signoff, and merge surface. Repository
documentation owns durable architecture and operating rules. Code, tests,
generators, and scripts own executable behavior. Chat history is never the
backlog.

## Authority

Use Linear for live:

- initiative outcomes, release cohorts, and terminal completion contracts;
- project outcomes and completion signals;
- issue scope, priority, readiness, ownership, and status;
- blocker, duplicate, and related-work relations;
- acceptance criteria and verification expectations; and
- dated reproduction, review, signoff, and completion evidence.

Use repository Markdown for durable decisions that future work must follow:
package ownership, runtime isolation, security boundaries, testing standards,
operator commands, and generator contracts. Do not maintain a second ordered
ticket list in repository docs.

When a live ordering or status statement in prose disagrees with Linear, Linear
controls. When a Linear issue proposes behavior that conflicts with a durable
repository contract, update the contract in the same change or revise the issue
before implementation.

The team-level
[Harness Template Delivery Standard](https://linear.app/coldets/document/harness-template-delivery-standard-964bb8f5d339)
is the concise Linear-side operating agreement.

## Team And Projects

Use team key `HAR`. If it is unavailable, stop and ask for the correct team
instead of creating work in a nearby team.

Projects are required for planned delivery work. A project should name one
outcome, its non-goals, entry conditions, and completion signal. Keep its state
current:

- [Harness Contract Enforcement](https://linear.app/coldets/project/harness-contract-enforcement-0a6c7a919adc)
  owns template hardening, backlog revalidation, contract enforcement, and the
  generic completion gate.
- [Generic Application Foundation](https://linear.app/coldets/project/generic-application-foundation-59a314de3d13)
  owns the product-neutral application spine. Its
  [core plan](https://linear.app/coldets/document/generic-application-core-plan-a1b27573ae0d)
  defines the application boundary.
- [Customer Software Factory](https://linear.app/coldets/project/customer-software-factory-9fd4b4f785a3)
  owns commercial posture, repeatable customer creation, managed source
  lifecycle, generated-customer proof, and release certification.
- Specialist projects own retained access, durability, capability, generator,
  and journey work. Optional capability projects must not block the generic
  application without a concrete shared dependency.

Mark a project Completed when its retained issues and completion signal are
closed. Do not leave finished project work Planned.

## Initiatives And Releases

Use a Linear initiative to group the project lanes required for one product
outcome. Use a Linear release to define the exact issue cohort for a supported
version. Projects and milestones organize scope; they do not replace release
membership or blocker relations.

The [Customer Software Factory initiative](https://linear.app/coldets/initiative/customer-software-factory-2d2bf20ca544)
owns the Factory v1 outcome. Its description contains a machine-readable
`codex-program` marker that resolves one release and one terminal issue. Read
[`../automation/program-control.md`](../automation/program-control.md) before
changing that marker, release membership, the terminal issue, or automation
selection based on them.

The marker also owns the sorted, append-only UUID manifest of every issue ever
admitted to the release. Assigned release membership must exactly match that
manifest. Do not unassign admitted issues or delete manifest entries; canceled,
duplicate, or replaced scope remains in the release with its machine-readable
disposition so automation can detect silent scope loss.

Every active issue in a governed release must reach the terminal issue through
`blocks` relations. The release-owned graph must be acyclic, every active
blocker must belong to the release, and a `Todo` issue must have no unresolved
blocker. Completed external prerequisites may remain as historical evidence.

`shadow` program status is audit-only and cannot alter an open daily wave.
`active` status makes release membership and terminal reachability mandatory
for new planning, promotion, cohort formation, and builder claims. Cycles still
limit work in progress; they never define the roadmap.

## What Belongs In Linear

Track:

- confirmed bugs and tenant, security, or durability risks;
- unfinished core primitives and placeholder behavior;
- product workflow slices;
- architecture and dependency cleanup;
- generator, registry, and distribution improvements;
- missing unit, integration, API, journey, or browser proof;
- follow-up work from code review; and
- automation-generated findings that still require human triage.

GitHub issues are reserved for public reports, external contributors, or
workflows that must stay next to repository-hosted discussion. The Linear
Harness Automation Operations Ledger is authoritative for recurring automation
runs and blocker transitions; GitHub issue #9 is an emergency fallback only
while Linear is unavailable. Link Linear work from the PR instead of creating
two live backlogs for the same outcome.

## Issue Shape

Every implementation issue must fit one branch and one reviewable PR. Split a
feature by durable vertical outcome rather than by frontend/backend task lists.
One issue may cross UI, API, package, persistence, audit, and tests when all of
those pieces are required for one observable user outcome.

“Reviewable” describes a coherent outcome and honest acceptance boundary, not a
single model-input window or line-count ceiling. Large coherent PRs remain
eligible and use the resumable pass contract in
[`../automation/review-progress.md`](../automation/review-progress.md). Size
alone never sends an issue to `Needs Human Assistance` or makes a split
mandatory.

Use titles such as:

```txt
[storage] Guard lifecycle transitions by expected status
[app] Replace the placeholder dashboard with organization-scoped data
[journeys] Prove the generic browser-to-audit application spine
```

Descriptions should contain:

```md
## Context

## Scope

## Acceptance Criteria

- [ ] TODO

## Verification

- [ ] TODO

## References
```

Name likely owners and boundaries, but do not turn the issue into an
implementation transcript. Acceptance criteria should describe observable
success, authorization and tenant behavior, durable side effects, failure
behavior, and honest empty or provider states where relevant.

### Discovery Versus Delivery

Open-ended ideas belong in discovery before they become implementation work.
Apply `delivery:discovery` when the issue still needs product shaping, boundary
research, or decomposition. A discovery issue may produce a decision, non-goals,
a prototype, and a blocker-linked tree of bounded child issues; unattended
builders must not implement or cycle-assign it.

A delivery issue is eligible for the Ready Contract only when one observable
outcome fits one reviewable PR. Do not convert a broad discovery issue into a
large implementation transcript. Close the discovery artifact when its
decision is recorded, and admit its independently bounded children through the
normal Ready Contract.

## Ready Contract

An issue may move to `Todo` only when all of the following are true:

- the gap is reproduced or confirmed against current `main`;
- one project owns the outcome;
- scope fits one branch and one PR;
- acceptance criteria are observable and bounded;
- authorization, tenant, audit, provider, transaction, and failure boundaries
  are named when relevant;
- focused verification commands and required fixtures are listed;
- required repository documentation is identified;
- blocker and duplicate relations are correct; and
- when program control is active, the issue belongs to its release and reaches
  its terminal issue; and
- the issue does not carry `delivery:discovery` or another delivery deferment;
  and
- no unresolved decision would materially change the implementation.

Speculative findings and unverified old review notes stay in `Backlog`.

## Status Contract

Use the current HAR states with these semantics:

```txt
Backlog -> Todo -> In Progress -> In Review -> Done
             \          \-> Has Questions -> recorded state
              \----------> Needs Human Assistance -> recorded state
```

- `Backlog`: needs triage, evidence, revalidation, or future sequencing.
- `Todo`: ready for an agent or developer to implement without a new product
  decision. A recovery may transition an issue into `Todo` while retaining its
  deterministic branch only when a current exact-head `status: adoptable`
  orphan-branch marker makes that branch claimable by the builder.
- `In Progress`: implementation or an explicitly bounded investigation is
  active.
- `In Review`: the branch is pushed, required targeted checks passed, and
  `pnpm signoff:ci` published evidence for the exact pushed SHA, except for the
  responder-only partial-adoption recovery state defined below. A valid
  incomplete `codex-review-progress` chain remains `In Review` across bounded
  reviewer passes without a response or human-assistance label.
- `Has Questions`: automation needs one or more material answers that cannot be
  inferred safely from repository contracts, current source, or the issue.
  This is an answer queue, not a request for hands-on work. Batch the questions
  in one structured comment and record the prior state and recovery state.
- `Needs Human Assistance`: automation requires hands-on intervention such as
  a credential, permission, external-system change, legal approval, or another
  action it cannot perform. The blocking comment must name the prior state,
  requested action, and objective recovery evidence.
- `Done`: the implementation is merged and completion evidence is recorded.
  Non-code planning work may close after its Linear and repository artifacts
  are verified.
- `Canceled` or `Duplicate`: no longer valid or owned elsewhere. Record the
  disposition before closing. Release-owned program scope uses the
  machine-readable `codex-program-disposition` comment marker defined in
  `docs/automation/program-control.md`.

Do not use status as a substitute for blocker relations, and do not move an
issue to Done because code exists only on an unmerged branch.

For unattended delivery, each forward transition has one owner:

| Transition | Owner | Required evidence |
| --- | --- | --- |
| `Backlog -> Todo` | Reviewer after merge or queue promoter. | Every blocker is Done and the Ready Contract was revalidated against current `main`. |
| `Todo -> In Progress` | Builder. | The deterministic remote branch lock exists and a builder lease is recorded. |
| `In Progress -> In Review` | Builder. | A ready PR exists and `signoff/ci` succeeds on its exact pushed head. |
| `In Review -> Done` | Independent reviewer/merger. | The reviewed exact head was squash-merged and completion evidence is recorded. |
| Any nonterminal state -> `Has Questions` | Role that proves a material answer is required. | A parseable question marker batches every known material question, inferred answers, prior state, and recovery test. |
| `Has Questions` -> prior/recovery state | Recovery operator. | Every material question has an attributable answer and the issue remains valid at the recorded branch/head when applicable. |
| `In Progress` or `In Review` -> `Needs Human Assistance` | Role that proves the ticket blocker. | A parseable blocker marker names the prior state, evidence, exact requested action, and recovery test. |
| `Needs Human Assistance` -> prior state | Recovery operator. | The requested action is objectively complete, every blocker is Done, and retained PR evidence still matches the recorded exact head. |

The PR reconciler may repair Linear after an event that already happened
externally, such as reconciling an already-merged PR to `Done`; it does not gain
merge authority. GitHub labels represent review sub-states without expanding
the Linear workflow: `status:needs-review-response` hands the PR to the
responder, while `status:needs-human` records hands-on intervention or an
external action. Both normally keep the PR open; `status:needs-human` mirrors
the Linear `Needs Human Assistance` state for GitHub routing.

A retained open PR may return directly from `Needs Human Assistance` to
`In Review` only as recovery-operator-owned drift restoration after a parseable
ticket-blocker marker is resolved with objective evidence. The PR must remain
on the recorded branch and unchanged exact signed head, every blocker must be
`Done`, and the issue's scope and acceptance criteria must still hold. This
exception does not let the recovery operator review code, merge, or advance new
implementation past the normal builder transitions.

An unsigned retained PR has one narrower exception: after its blocker is
formally resolved, an exact `codex-partial-adoption` marker may restore the
unchanged `published_head_sha` to `In Review` with
`status:needs-review-response` and next owner `responder`. This is a routing
state, not a ready-review claim. The responder must complete verification,
publish `signoff/ci` for that exact head, and leave the normal ready handoff
before the response label is removed or reviewer/merger ownership resumes.

Use four interruption classes:

- **Question:** a material product or implementation answer is missing, but no
  external action is needed. Move the issue to `Has Questions`, batch all known
  questions, and preserve real blocker relations. Reversible details that are
  already implied by source and contracts should be inferred and recorded,
  not escalated as preference questions.

- **Ticket blocker:** affects one issue. Preserve or add the real `blockedBy`
  relation, move the issue to `Needs Human Assistance`, comment with evidence
  and the exact requested action, add a parseable open ticket-blocker marker
  when a pushed branch or PR is retained, and leave unrelated automation
  active. The recovery operator may close that marker only after the requested
  action is independently proven and no blocker remains. Signed PRs use direct
  restoration; unsigned partials use the responder-only adoption exception
  above.
- **Recoverable run failure:** preserves the current stage and leaves a handoff
  for retry or lease-reaper recovery.
- **Systemic blocker:** shared auth, repository access, runtime, signoff, or
  merge capability is unavailable. Create or update one deduplicated
  `source:automation` blocker issue with a stable key. Matching scheduled roles
  must no-op until the exclusive maintenance owner proves recovery and closes
  the breaker. General provider failures belong to the recovery operator;
  cycle-marker, assignment, formation, and rollover failures belong to the
  cycle steward. The owner bypasses a matching breaker only for its named safe
  recovery probe and blocker-record updates, not for unrelated work.

Read [`../automation/autonomous-development.md`](../automation/autonomous-development.md)
for the marker, notification, lease, and role contracts.

## Cycles

HAR uses cycles as daily delivery waves, not deadlines. The objective is roughly
one completed wave per 24 hours, with no cooldown. A wave may close earlier when
no valid delivery or reconciliation transition remains. At 24 hours it may
carry valid active branch or PR work forward without treating carryover as
failure.

The active cycle description contains an append-only `codex-cycle-cohort`
marker naming every original admission, later exit, replacement, and carryover.
Never rewrite the original issue list to conceal historical membership. Keep
`Backlog` and cycle-free ready `Todo` outside cycles, and do not populate future
cycles. Use projects, releases, priority, and blocker relations for future
dependency waves.

At early rollover, interrupted work exits and the steward starts the next wave
as soon as the derived active set has no valid next transition. At daily
turnover, valid `In Progress` branches and live `In Review` PRs may carry into
the successor and consume its capacity; unclaimed `Todo` returns to the ready
horizon for re-ranking. Questions, human-assistance work, and dependency
blockers remain cycle-free until recovery.

The cycle steward owns unattended wave formation and rollover. It prefers
Linear's authenticated `linear_cycle_start_upcoming_today` tool for
`cycleStartUpcomingCycleToday`, and
`linear_cycle_update_description` for the cohort marker. Both tools perform
their own exact readback and are injected only into that role on `cs-box`.

An explicitly authorized interactive operator may use Linear's UI as a
velocity-preserving fallback when the authenticated helper has no upcoming
cycle, Linear's calendar boundary would otherwise idle ready work, or the
helper is unavailable. The operator may repair cycle dates, activate a
successor, or append a fresh cohort event to the still-current cycle. Before
and after every mutation, read back the current and next cycles, membership,
and issue states through the authenticated connector. Preserve the append-only
cohort history, keep ineligible work cycle-free, and do not leave a partially
assigned successor. Missing cycle automation alone must not pause ready work.
If the native editor would normalize the multiline marker, discard that edit
and record a chained Operations Ledger admission event whose complete issue
list exactly matches the current cycle's live non-terminal membership. That
event is an authoritative active-cohort extension for builders until the
description-only helper is available; it does not waive Ready Contract or
blocker checks.
See
[`../automation/factory-cadence.md`](../automation/factory-cadence.md) and
[`../automation/janitor-automation.md`](../automation/janitor-automation.md).

## Standard Delivery Loop

1. Choose the highest-priority unblocked `Todo` issue allowed by the active
   program and open daily wave, unless the user directs otherwise.
2. Create and push `codex/har-123-short-slug` from current `origin/main`; branch
   creation is the hard lock.
3. Only after the remote branch exists, record the builder lease, re-read the
   exact branch/issue/lease tuple, and move the issue to `In Progress`.
4. Read the issue and relevant repository contracts.
5. Reconfirm the current behavior before editing.
6. Implement the smallest complete vertical slice.
7. Add focused unit tests for deterministic behavior and meaningful UI state
   selection; do not freeze incidental styling, copy, or DOM structure.
8. Add integration tests for database, auth, transaction, provider, or package
   boundaries touched by the change.
9. Use available computer control or the repository browser runner against
   worktree-specific canonical URLs to inspect real UX, accessibility, cookies,
   console, network, and failure behavior when the issue has a browser surface.
10. Commit deterministic API/journey/browser e2e proof for load-bearing user
   flows. Exploratory browser evidence does not replace automated regression
   coverage.
11. Update durable repository docs in the same change.
12. Push the exact commit, run `pnpm signoff:ci`, and use `pnpm verify` or
    `pnpm verify:full` when the risk needs broader coverage.
13. Confirm `signoff/ci` success on the exact PR head. Record commands, results,
    screenshot/log references, and the signed SHA in the issue or PR, then move
    it to `In Review`.
14. An independent reviewer validates the issue, diff, discussions, required
    evidence, exact-head signoff, and mergeability without editing code.
15. The reviewer requests bounded changes, records a blocker, or squash-merges
    the PR. Move to `Done` only after merge and acceptance confirmation.
16. After merge, promote direct successors only when every blocker is Done and
    the Ready Contract still holds.

## Verification In Issues

Select the smallest sufficient layers and name them explicitly:

- **Unit** for schemas, policies, pure transformations, component states, and
  deterministic service behavior.
- **Integration** for database constraints, transactions, Better Auth, email,
  storage, payments, providers, and adapters.
- **API or journey e2e** for public transport, cross-package behavior, durable
  side effects, audit, and allow/deny paths.
- **Computer/browser exploration** for real session/cookie behavior, UX,
  accessibility, visual states, console, and network failures.
- **Automated browser e2e** for load-bearing browser flows whose UI could look
  complete while authorization, persistence, audit, or provider behavior is
  broken.
- **Signoff** for the exact pushed SHA after the source-owned PR checks.

“Tested manually” is not sufficient completion evidence for a durable,
authorization-sensitive, or load-bearing browser path. Follow
[`testing.md`](./testing.md) for repository mechanics.

## Labels

Keep labels boring and reusable:

- type: `type:bug`, `type:feature`, `type:cleanup`, `type:docs`, `type:test`;
- source: `source:automation`, `source:review`;
- area: `area:app`, `area:actions`, `area:agents`, `area:api`, `area:auth`,
  `area:chat`, `area:cli`, `area:documents`, `area:evidence`, `area:examples`,
  `area:exports`, `area:generators`, `area:journeys`, `area:payments`,
  `area:queues`, `area:storage`, `area:workflows`, `area:workspaces`.

`deferred:registry` is the one temporary delivery-deferment label: automatic
cycle formation and replacement must skip it until a human removes it. It
applies only to source-registry work, not unrelated uses of the word
“registry”.

`delivery:discovery` classifies reusable shaping work that must produce a
decision or bounded child tickets before unattended implementation. The label
exists in the HAR team and excludes the issue from promotion, cycle formation,
replacement, and builder selection.

Create a new label only when multiple future issues will use it.

## Priorities

Priority describes risk and delivery impact:

- `Urgent`: data loss, tenant isolation, security, or broken deploys.
- `High`: incorrect durable state, missing audit, core placeholder behavior, or
  a blocked load-bearing product path.
- `Medium`: important hardening, known correctness gaps, optional provider
  surfaces, or useful developer leverage.
- `Low`: non-blocking cleanup, documentation, or polish.

Priority does not make an unverified issue ready.

## Branches, Pull Requests, And Migrated Issues

- Branch: `codex/har-123-short-slug`.
- Include `HAR-123` in commits when useful, especially on multi-commit branches.
- Start a one-issue PR title with the issue id.
- Link the Linear issue and list verification in the PR body.
- Do not bundle unrelated issues unless their relations and the PR explain why
  they must land together.

GitHub issues migrated into Linear remain open until their implementation PR
lands. The PR must include the Linear reference and the appropriate GitHub
closing keyword, using `owner/repo#number` when ambiguity is possible.

## Revalidating And Closing Old Work

Before implementing an old review or automation finding, inspect current code
and run the focused test or reproduction. Choose one disposition:

- keep and rewrite with current evidence;
- merge or mark duplicate;
- defer in Backlog as explicitly optional; or
- cancel because it is stale, speculative without a current trigger, or no
  longer aligned.

Leave a concise evidence comment before closing. Do not preserve an issue only
because it once described a reasonable idea.

## Automation Reviews

Automated reviews create `source:automation` issues in `Backlog`; they do not
push fixes or promote themselves to `Todo`. Include the reviewed package/app,
why it was selected, current file or log evidence, severity, reproduction,
verification, proposed owner, and whether the finding is confirmed or
speculative. A human or agent must revalidate it before implementation.
