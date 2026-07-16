# Hardening Record

Linear team `HAR` is the source of truth for live hardening scope, order,
priority, readiness, blockers, ownership, and completion. This file records only
the durable baseline already established in the repository. It must not contain
a copied next-ticket queue.

## Live Planning

- [Harness Contract Enforcement](https://linear.app/coldets/project/harness-contract-enforcement-0a6c7a919adc)
  owns active template hardening, backlog revalidation, and the final completion
  gate.
- [Generic Application Foundation](https://linear.app/coldets/project/generic-application-foundation-59a314de3d13)
  owns the product-neutral application shell, dashboard, settings, invitation,
  and browser-to-audit work.
- [Harness Template Delivery Standard](https://linear.app/coldets/document/harness-template-delivery-standard-964bb8f5d339)
  defines readiness, status, verification, and completion in Linear.
- [Generic Application Core Plan](https://linear.app/coldets/document/generic-application-core-plan-a1b27573ae0d)
  defines the application boundary and current issue graph.

Use [`linear.md`](./linear.md) for the repository-side workflow contract. Read
the relevant Linear project and issue immediately before choosing or starting
work; do not infer current order from this file or chat history.

## Established Baseline

| Phase | Durable closure | Linear work |
| --- | --- | --- |
| 0 | Removed the organization-digest placeholder from the enabled product surface and classified it as a disabled example. | HAR-39 |
| 1 | Closed the declared action surface with 131/131 source-backed references checked. | HAR-41 |
| 2 | Made example materialization adapter-owned, receipt-driven, safely cleanable, and integration-tested. | HAR-35, HAR-36, HAR-37 |
| 3 | Classified all 40 workspaces, enforced selected contradictions, and reached a strict zero-finding invariant report. | HAR-40, HAR-52 |
| 4 | Proved shadcn-compatible source installation for a representative pack and added an idempotent, bounded project rename command. | HAR-58, HAR-57 |
| 4.5 | Made local exact-SHA signoff the handoff path and replaced stale knowledge mirrors with executable sources. | HAR-59 |

These closures describe behavior already present on `main`; they are not a
promise that every adjacent backlog idea remains valid.

## Revalidating Old Findings

Before retaining or implementing an older review finding:

1. inspect current `main` and the owning repository contract;
2. reproduce the gap or establish current source evidence;
3. run the smallest focused test that distinguishes a real gap from stale
   history;
4. choose one Linear disposition: keep and rewrite, merge or mark duplicate,
   defer as explicitly optional, or cancel with evidence;
5. move the issue to `Todo` only when it is unblocked and fits one branch and
   one reviewable PR.

Optional AI, chat, agents, documents, evidence, connectors, exports, evaluation,
and registry work must not block the generic application unless a Linear issue
names a concrete shared session, authorization, persistence, audit, runtime, or
browser dependency.

## Adding New Hardening Work

A new hardening issue must identify a confirmed bug, unfinished core primitive,
end-to-end seam, or repeatable new-product leverage. Include current file or log
evidence, bounded acceptance criteria, verification commands, documentation
impact, and correct relations. Speculative architecture ideas stay in Backlog
and should be canceled when their stated trigger never materializes.

Repository documentation should change with the behavior it governs. Linear
should change whenever the live plan, priority, blocker graph, or completion
evidence changes.
