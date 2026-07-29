# Harness Software Factory Cadence

The factory separates continuous delivery from scheduled governance. Delivery
roles may run around the clock; planning, portfolio control, and human attention
use predictable daily and weekly windows. All times use the operator's local
team timezone.

## Continuous Delivery Loop

Stagger each hourly pulse so one stage can hand work to the next without two
roles racing on the same artifact:

| Minute | Role | Output |
| --- | --- | --- |
| `:05` | Builder | One claimed issue or one signed ready PR. |
| `:20` and `:50` | Reviewer/merger | Exact-head decision or merge. |
| `:35` | Responder | One review signal resolved and re-signed. |
| `:55` | Janitor/promoter | Recovery, reconciliation, and bounded promotion. |

Each role processes at most one implementation or PR transition per run. This
keeps claims atomic and lets more hosts increase throughput without weakening
ownership. Each cycle commits to at most six delivery issues across `Todo`,
`In Progress`, and `In Review`; `Has Questions` and
`Needs Human Assistance` are visible interruption queues, not hidden WIP.

## Programs, Releases, And Cycles

[`program-control.md`](./program-control.md) defines the release-scoped product
program. The release says what contributes to the supported outcome, the
blocker graph says in what order it can complete, and the cycle marker limits
the small set available for near-term builder claims.

An active program narrows planning, promotion, and new claims to release issues
that reach its terminal issue. A shadow program is audit-only and cannot change
the current fixed cohort. Cycle rollover never admits an issue merely because
it belongs to the release, and release membership never overrides an unresolved
blocker or the Ready Contract.

Source-registry work is a deferred optional lane while the generic application
foundation is still being stabilized. An issue carrying `deferred:registry`
must not enter an automatically formed or replacement cycle cohort. A human
explicitly re-admits it by removing that label after revalidating the product
need; this rule does not classify unrelated machine-resource or command
registries as source-registry work.

## Fixed Cohorts And Immediate Rollover

The current cycle is a fixed delivery cohort, not a queue that is refilled as
work completes. Before a builder can claim work, the cycle description records
the committed issue identifiers in a `codex-cycle-cohort` marker. Completing an
issue shrinks remaining work; it does not create a vacancy.

Membership changes only when an issue leaves delivery before useful work can be
claimed because it enters `Has Questions`, `Needs Human Assistance`, or becomes
dependency-blocked. Remove that interrupted issue from the cycle and, when a
ready replacement exists, record a one-for-one replacement in the marker. Do
not replace completed work or expand the original capacity.

As soon as every named cohort issue is terminal and PR reconciliation is
complete, close the cycle and use Linear's **Start cycle today** operation on
the next cycle. Form its fixed cohort immediately with up to six ready issues;
fewer is healthy when fewer are truly ready. Keep future cycles empty. The
one-week schedule is a maximum time envelope, not a minimum duration or a
reason to wait.

## Working Day

- `07:45`: daily operations and program review checks automation health, the
  shadow or active release graph, stale leases, question and assistance queues,
  current-cycle capacity, and systemic breakers. Until the read-only program
  auditor is deployed, the graph portion is a manual shadow check.
- `08:00` Monday/Wednesday/Friday: scout reviews one risk-selected target under
  the weekly finding budget.
- `17:30`: daily closeout records throughput, aging WIP, escaped blockers,
  unanswered questions, and the next critical-path issue. It creates no work
  unless a concrete finding is proven.

Continuous roles remain active outside these windows. The daily reviews are
management controls, not gates that idle an otherwise healthy pipeline.

## Working Week

- Monday `07:30`, sprint planning: audit the active fixed cohort and prepare the
  cycle-free ready horizon. Form a cohort only when the current cycle is empty
  or explicitly `forming`; never top up an open cohort. When program control is
  active, admit only release issues that reach the terminal issue and do not
  carry `deferred:registry`. Prefer the critical dependency path, then
  independent roots that unlock separate areas.
- Wednesday `12:00`, mid-cycle risk review: rebalance priority only when
  evidence changes; do not churn scope to make charts look healthy.
- Friday `16:00`, sprint review and retrospective: summarize merged outcomes,
  carryover, cycle time, question/assistance aging, scout yield, automation
  failures, and one bounded process improvement.
- Sunday `16:00`, backlog curation: revalidate the oldest bounded batch, close
  obsolete or duplicate issues with evidence, repair relations, and prepare
  candidates for Monday without assigning backlog work to a cycle.

During the first four cycles, use the fixed six-item WIP ceiling. After four
complete cycles, planning may set the next ceiling from the median number of
issues completed per cycle, rounded down and bounded between three and eight.

## Review Metrics

Use a small set of decision-driving measures:

- merged issues and accepted PRs per cycle;
- median Todo-to-Done and In-Progress-to-Done time;
- carryover count and reason;
- time in `Has Questions` and `Needs Human Assistance`;
- reopened or reverted work;
- scout findings created, refreshed, suppressed, and accepted; and
- automation no-work, recoverable-failure, and systemic-breaker counts.

Do not optimize for issue creation, raw agent runs, comment volume, or nominal
utilization. A healthy factory has short queues, explicit interruptions, high
merge throughput, and frequent no-finding scout runs.
