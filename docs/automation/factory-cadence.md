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
| `:55` | Janitor/promoter | Recovery, reconciliation, and bounded queue refill. |

Each role processes at most one implementation or PR transition per run. This
keeps claims atomic and lets more hosts increase throughput without weakening
ownership. The queue target is three to six current-cycle issues across
`Todo`, `In Progress`, and `In Review`; `Has Questions` and
`Needs Human Assistance` are visible interruption queues, not hidden WIP.

## Working Day

- `07:45`: daily operations review checks automation health, stale leases,
  question and assistance queues, current-cycle capacity, and systemic breakers.
- `08:00` Monday/Wednesday/Friday: scout reviews one risk-selected target under
  the weekly finding budget.
- `17:30`: daily closeout records throughput, aging WIP, escaped blockers,
  unanswered questions, and the next critical-path issue. It creates no work
  unless a concrete finding is proven.

Continuous roles remain active outside these windows. The daily reviews are
management controls, not gates that idle an otherwise healthy pipeline.

## Working Week

- Monday `07:30`, sprint planning: reconcile the prior cycle, revalidate
  blockers, and fill the current cycle to the capacity target. Prefer the
  critical dependency path, then independent roots that unlock separate areas.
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
