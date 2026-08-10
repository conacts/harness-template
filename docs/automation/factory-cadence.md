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
| `:00` | Lease reaper | One stale lease or orphan branch made explicit. |
| `:05` | Builder | One claimed issue or one signed ready PR. |
| `:15` | PR reconciler | One already-closed or merged PR reflected into Linear. |
| `:20` and `:50` | Reviewer/merger | Exact-head decision or merge. |
| `:30` | Recovery operator | One question, ticket blocker, or systemic breaker resolved. |
| `:35` | Responder | One review signal resolved and re-signed. |
| `:45` | Queue promoter | One current-main-ready issue moved from `Backlog` to `Todo`. |
| `:55` | Cycle steward | One cohort formation, exit, carryover, or rollover transition. |

Each role processes at most one owned transition per run. This keeps claims
atomic and makes transition ownership observable. `cs-box` is the
sole active unattended execution host. Developer machines author, validate, and
publish automation configuration, but their timers remain paused.

The five maintenance roles replace the former all-purpose janitor. Their
selectors and mutations are disjoint: a recovery worker never promotes, a
promoter never changes a cycle, and a cycle steward never repairs a lease or PR.
[`janitor-automation.md`](./janitor-automation.md) owns the complete boundary.

## Programs, Releases, And Cycles

[`program-control.md`](./program-control.md) defines the release-scoped product
program. The release says what contributes to the supported outcome, the
blocker graph says in what order it can complete, and the cycle marker limits
the small set available for near-term builder claims.

An active program narrows planning, promotion, and new claims to release issues
that reach its terminal issue. A shadow program is audit-only and cannot change
the current daily wave. Cycle rollover never admits an issue merely because it
belongs to the release, and release membership never overrides an unresolved
blocker or the Ready Contract.

Source-registry work is a deferred optional lane while the generic application
foundation is still being stabilized. An issue carrying `deferred:registry`
must not enter an automatically formed or replacement cycle cohort. A human
explicitly re-admits it by removing that label after revalidating the product
need; this rule does not classify unrelated machine-resource or command
registries as source-registry work.

## Daily Delivery Waves

Treat each Linear cycle as a daily delivery wave and WIP control, not a deadline
or promise that every admitted issue will merge before turnover. A healthy
factory aims to complete roughly one wave per day, may close one earlier when
no transitionable work remains, and accepts evidence-backed carryover without
penalty.

Before a builder can claim work, the cycle description records every admitted
issue in a `codex-cycle-cohort` marker. That original admission list is
append-only history. Completing or interrupting an issue shrinks the derived
active set; never rewrite the original list to hide an admission. Record exits,
replacements, and carryovers as append-only events in the marker.

An issue in `Has Questions`, `Needs Human Assistance`, or with a newly
unresolved dependency exits active delivery immediately. A pre-work exit may
receive at most one ready replacement without expanding capacity. An
interrupted issue is reconsidered through normal recovery and readiness; it
does not automatically invade a later open wave.

The cycle steward rolls over in either condition:

1. **Early completion:** no admitted issue has a valid next builder, responder,
   reviewer, merger, or reconciliation transition.
2. **Daily turnover:** the marker has been open for 24 hours.

At daily turnover, `In Progress` work with a valid branch and lease and
`In Review` work with a live PR may carry into the successor. Carryovers consume
the successor's capacity before fresh `Todo` issues are selected. Unclaimed
`Todo` issues return to the cycle-free ready horizon for re-ranking. Questions,
hands-on blockers, and dependency-blocked issues remain in their visible
interruption queues without a cycle assignment. Age alone never cancels,
downgrades, or declares an issue late.

Use the `cs-box`-only `linear_cycle_start_upcoming_today` tool for Linear's
authenticated **Start cycle today** operation. Use
`linear_cycle_update_description` only for the complete cohort marker. Each
tool hardcodes its GraphQL mutation and performs a fresh readback; the runner
injects them only into the cycle steward. Read both cycles and every carried
assignment back before forming the successor.

When the helper has no upcoming cycle, Linear's calendar boundary prevents an
immediate successor, or the helper is unavailable, an explicitly authorized
interactive operator may use Linear's UI to keep delivery moving. The operator
may repair cycle dates, activate a successor, or append a new cohort event to
the current cycle and admit ready work there. Exact authenticated connector
readback before and after the mutation is mandatory, the cohort marker remains
append-only, and partial successor assignment is still forbidden. Record the
fallback and its readback on the operations ledger; do not create a systemic
pause solely because cycle automation cannot advance.

If Linear's native editor would normalize or flatten the multiline cohort
marker, leave that marker byte-for-byte intact. Append a `codex-cycle-event`
admission to the Operations Ledger, chain it from the marker's current event,
and assign exactly the event's issue list to the current cycle. The event is a
valid active-cohort extension only when exact readback proves the full live
non-terminal membership matches it; builders may then select from that event
without waiting for a description-only helper.

Form the next wave immediately from eligible carryovers and the highest-value
ready issues, up to the measured active-work capacity. Fewer is healthy when
fewer are truly ready. Keep future cycles empty, and never delay delivery merely
to reach a nominal date or wait for a provider-created successor.

## Working Day

- `07:45`: daily operations and program review checks automation health, the
  shadow or active release graph, stale leases, question and assistance queues,
  current-cycle capacity, and systemic breakers.
- `08:00` Monday/Wednesday/Friday: scout reviews one risk-selected target under
  the weekly finding budget.
- `17:30`: daily closeout records throughput, aging WIP, escaped blockers,
  unanswered questions, and the next critical-path issue. It creates no work
  unless a concrete finding is proven.

Continuous roles remain active outside these windows. The daily reviews are
management controls, not gates that idle an otherwise healthy pipeline.

## Working Week

- Monday `07:30`, planning review: audit the active wave and prepare the
  cycle-free ready horizon. Planning may refine priority, dependency order, and
  capacity evidence, but only the hourly cycle steward forms or changes a
  cohort. When program control is active, candidates must reach the terminal
  issue and must not carry `deferred:registry` or `delivery:discovery`. Prefer
  the critical dependency path, then independent roots that unlock separate
  areas.
- Wednesday `12:00`, mid-cycle risk review: rebalance priority only when
  evidence changes; do not churn scope to make charts look healthy.
- Friday `16:00`, sprint review and retrospective: summarize merged outcomes,
  carryover, cycle time, question/assistance aging, scout yield, automation
  failures, and one bounded process improvement.
- Sunday `16:00`, backlog curation: revalidate the oldest bounded batch, close
  obsolete or duplicate issues with evidence, repair relations, and prepare
  candidates for Monday without assigning backlog work to a cycle.

During the first four daily waves, use the fixed six-item WIP ceiling. After
four completed waves, planning may recommend the next ceiling from the median
number of issues completed per 24 hours, rounded down and bounded between three
and eight. Carryovers consume that ceiling. A larger ready horizon does not
justify a larger active cohort; increasing actual delivery throughput requires
measured builder and review capacity.

## Review Metrics

Use a small set of decision-driving measures:

- merged issues and accepted PRs per cycle;
- median Todo-to-Done and In-Progress-to-Done time;
- carryover count and reason;
- time in `Has Questions` and `Needs Human Assistance`;
- review generations, repeated signal keys, and responder-to-reviewer time;
- reopened or reverted work;
- scout findings created, refreshed, suppressed, and accepted; and
- automation no-work, recoverable-failure, and systemic-breaker counts.

Do not optimize for issue creation, raw agent runs, comment volume, or nominal
utilization. A healthy factory has short queues, explicit interruptions, high
merge throughput, and frequent no-finding scout runs.
