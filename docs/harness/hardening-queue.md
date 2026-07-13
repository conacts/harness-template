# Hardening Queue

Use this page as the handoff record for package review findings that are not
being fixed immediately. Linear is the active backlog. This file should stay
short and should not duplicate full issue descriptions.

## Current Baseline

| Phase | Closure | Linear work |
| --- | --- | --- |
| 0 | Removed the organization-digest placeholder from the enabled product surface and classified it as a disabled example. | HAR-39 |
| 1 | Closed the declared action surface with 131/131 source-backed references checked. | HAR-41 |
| 2 | Made example materialization adapter-owned, receipt-driven, safely cleanable, and integration-tested. | HAR-35, HAR-36, HAR-37 |
| 3 | Classified all 40 workspaces, enforced selected contradictions, and reached a strict zero-finding invariant report. | HAR-40, HAR-52 |
| 4 | Proved shadcn-compatible source installation for a representative pack and added an idempotent, bounded project rename command. | HAR-58, HAR-57 |
| 4.5 | Reconciled completed work, made local exact-SHA signoff the handoff path, and replaced stale knowledge mirrors with executable sources. | HAR-59 |

Phases 0 through 4 are implemented and reconciled in Linear. Phase 4.5 owns the
local signoff and knowledge-source cleanup at the current handoff seam.

## Next Queue

Use the following order. The issue descriptions and Linear relations remain the
source of truth for exact scope and blocker state.

| Order | Work | Purpose |
| --- | --- | --- |
| 1 | Phase 4.5 handoff | Complete HAR-59, commit the local signoff and knowledge-source change, push it, then record verification evidence. |
| 2 | Phase 5A: boundary classification | Classify public versus internal service methods (HAR-43), non-chat durable resource links (HAR-54), connector cleanup/materialization boundaries (HAR-45, HAR-55), connector DB readiness (HAR-50), and durable outbox ownership before deriving the side-effect matrix (HAR-32 then HAR-53). |
| 3 | Phase 5B: authorization proof | Classify which mature actions require journeys (HAR-42), then add minimum-permission allow/deny proof (HAR-48). Consolidated access setup (HAR-49) follows the HAR-43 decision. |
| 4 | Phase 5C: enforcement propagation | Derive CLI action coverage (HAR-47), extend generator invariant/tool-closure fixtures (HAR-46), prove action audit expectations (HAR-44), and reconcile the stacked-PR protocol (HAR-51) with exact-SHA signoff. |
| 5 | Phase 5D: product proof | Add one real browser/session/organization/workspace/API/audit vertical slice (HAR-60), then make organization invitation email delivery honest (HAR-61). |
| 6 | Phase 5E: production and distribution guardrails | Close the payments optional-pack/no-default-CLI contract (HAR-31), settle license/release/security policy (HAR-62), add bounded dependency maintenance (HAR-63), enforce signoff when hosting supports it (HAR-64), then add rate-limit and deployed security-header/tracing proof (HAR-66, HAR-67). |
| 7 | Phase 5F: evaluation ownership | Add the explicit deterministic replay/evaluation boundary after action/journey/audit proof is stable (HAR-65). |
| 8 | Phase 5G: registry expansion | Publish only selected capabilities and packs whose dependency closure, authorization, durable links, side effects, and disposable installation fixtures are complete (HAR-68). |
| 9 | Final completion gate | Prove the generic template from a clean checkout through runtime, heavy verification, browser, registry, rename, strict invariants, docs, and exact-SHA signoff (HAR-69). |

Hosted registry infrastructure, install receipts, upgrade/uninstall behavior,
connector provider workspace splits, `@repo/*` scope renaming, and optional
PDF/OCR capability work are later decisions rather than prerequisites for
starting Phase 5.

Linear remains the source of truth for issue status, priority, and blockers.

## Completed Verification

| Issue | Result |
| --- | --- |
| [HAR-58](https://linear.app/coldets/issue/HAR-58/registry-prove-shadcn-source-installation-for-harness-capabilities) | Added a shadcn-compatible source registry with explicit kernel, capability, provider-adapter, and composed-pack items. Package-local manifests derive complete file inventories without duplicating package source; the disposable consumer validates pack dependencies and clean targets, installs the composed pack, links the resulting pnpm workspaces, and passes workspace, architecture, typecheck, build, and focused unit checks without root-catalog or environment writes. |
| [HAR-57](https://linear.app/coldets/issue/HAR-57/harness-add-idempotent-project-rename-command) | Added the root `pnpm rename` alias over Effect-backed write, dry-run, and check modes with normalized display/slug/snake identities, machine-readable changed/skipped/unresolved output, tracked-file and runtime-state boundaries, protected upstream repository references, symbolic-link and malformed UTF-8 safety, aligned check JSON/exit behavior, and idempotency coverage. A disposable renamed full-reference checkout uses an isolated Turbo cache and passes runtime setup, workspace checks, full typecheck, full build, and zero-result identity scans. |
| [HAR-52](https://linear.app/coldets/issue/HAR-52/architecture-extend-checks-for-selected-invariant-drift) | Added a focused invariant policy and checker, then wired it into `pnpm architecture:check`. Ten explicit classification, surface, transaction-matrix, registry, and dependency-resolution contradictions now fail; dependency-direction judgments remain separately reported advisories. The strict handoff mode fails on advisories too, and fixture coverage proves selected-versus-strict behavior. |
| [HAR-40](https://linear.app/coldets/issue/HAR-40/invariants-add-repository-invariant-report-and-package-classification) | Added one machine-readable classification for all 40 current app/package workspaces and an Effect-backed, source-derived report. The report separates implementation kind from distribution role, distinguishes valid absence from missing behavior, and bounds evidence output. Phase completion moved harness runtime-env selection into the kernel, removing the sole kernel-to-optional advisory. |
| [HAR-35](https://linear.app/coldets/issue/HAR-35/resolve-the-examples-materializer-testing-export-as-a-runtime-adapter) | Replaced the write-capable `@repo/examples/testing` runtime import with an explicit `@repo/examples/local` adapter, corrected runtime dependency classification, and retained scenario proof internals behind that facade. |
| [HAR-36](https://linear.app/coldets/issue/HAR-36/centralize-examples-materialization-receipt-and-resource-projection) | Moved receipt resource projection into `@repo/examples/local`. Receipts now derive deterministic resources and cleanup hints from the materialized `ResolvedExample`, enforce bounded arrays, strings, and serialized size, and leave only run, environment, source, formatting, and exit metadata to the CLI. |
| [HAR-37](https://linear.app/coldets/issue/HAR-37/add-cleanup-and-reset-support-for-materialized-examples) | Added receipt-driven cleanup with branded local target validation, deterministic run-scope checks, ownership-scoped DB inspection, `(order, resourceKey)` deletion ordering, idempotent skips, partial-failure summaries, fail-closed safety coverage, a sibling CLI/root command, and a DB-backed materialize/cleanup/removal integration flow. |
| [HAR-41](https://linear.app/coldets/issue/HAR-41/actions-close-unchecked-ai-sdk-action-surface) | Replaced the unproven `ai.generateObject` reference with the exported `AiService.generateObjectEffect` surface and added it to the source-backed SDK catalog. `pnpm actions:check` now reports 131/131 surfaces checked and zero unchecked. |
| [HAR-39](https://linear.app/coldets/issue/HAR-39/workflows-remove-or-complete-the-organization-digest-placeholder) | Classified organization digest as a `disabled-example`. The full API no longer mounts or documents its route, Vercel emits no schedule, and Workflow Nitro does not start for it; direct route tests preserve the reusable opt-in example. |
| [HAR-4](https://linear.app/coldets/issue/HAR-4/expand-actions-checker-coverage-package-by-package) | Expanded reverse-required OpenAPI coverage from Documents/Exports to the stable package owners: Agents, Chats, Documents, Evidence, Exports, Payments, and Workspaces. Added missing read/helper action declarations so `pnpm actions:check` now requires all trusted package API operations. |
| [HAR-3](https://linear.app/coldets/issue/HAR-3/update-generators-for-toolactionjourney-closure-rails) | Updated package, product-domain, and tool generator templates so generated rails point to the closure guide and spell out the action manifest, tool descriptor, coverage catalog, and agent/tool journey follow-up required before a tool surface is complete. |
| [HAR-2](https://linear.app/coldets/issue/HAR-2/write-the-toolactionjourney-closure-guide) | Added the closure guide tying action manifests, tool adapters, agent invocation, audit expectations, and journey proof into one standard before generator/checker hardening. |
| [HAR-1](https://linear.app/coldets/issue/HAR-1/harden-storagedocuments-ingestion-beyond-upload-backed-text) | Added deterministic Markdown and CSV upload parsing through the existing storage-backed document path, kept routes stable, updated docs, and verified focused documents/API/journey checks. |
| [HAR-5](https://linear.app/coldets/issue/HAR-5/verify-high-priority-paymentsauthstorage-hardening-remains-closed) | Verified payments/auth/storage hardening with focused unit, typecheck, and DB-backed integration tests. No code changes were required. |

## Review Baseline

The first queue pass checked the earlier package review findings against the
current code. Most previously raised P1/P2 findings were already fixed before
this queue was opened:

- `packages/agents`: tool execution is preflighted before side effects, approval
  and cancel action outcomes match audit outcomes, and workflow step sequence
  allocation uses repository state.
- `packages/actions`: required public API coverage ignores internal actions, and
  coverage errors include the missing reference.
- `packages/audit`: composed sensitive metadata keys are redacted, input
  validation runs before repository resolution, memory duplicate IDs fail, and
  README transaction guidance is current.
- `packages/chat`: private visibility checks, citation part-index validation,
  complete transcript reads, and action manifests for archive, participants,
  citations, and stream cancellation are present.
- `packages/evidence`: workspace and AI generation tenant links are validated,
  and duplicate null-span citations are guarded with a partial unique index.
- `packages/ai`: workspace tenant validation, explicit AI Gateway auth usage,
  and stable direct transaction repository resolution are present.
- `packages/auth`: managed API-key revocation requires a config id.
- `packages/harness`: dev cleanup filters to repo-owned service processes,
  doctor rejects non-local Postgres URLs, harness exec preserves shell
  overrides, and IPv6 loopback handling is shared.
- `packages/analytics`: server analytics derives the PostHog ingest host,
  rewrites derive region/self-hosted hosts, and the server entry is Node-safe.
- `packages/payments`: checkout/customer tenant checks, provider subscription
  tenant checks, idempotent checkout completion, and partial subscription
  snapshot behavior are covered.
- `packages/workspaces`: injected audit stays on the default DB transaction path,
  optional actor metadata is omitted from audit metadata when unset, and read
  actions are declared.
- `packages/tools`: dynamic approval uses the execution context provider,
  duplicate AI SDK tool names fail, and async/standard schema validation maps to
  typed tool validation errors.
- `packages/documents`: parse-run terminal updates are guarded by expected
  status, parse runs require available versions, and AI extraction has a source
  character cap.
- `packages/storage`: lifecycle transitions are guarded, byte operations reject
  unsupported providers, uploads verify size/checksum, organization-owner checks
  reject null organization ids, and custom keys use shared validation.
- `packages/exports`: failed finalization after storage upload cleans up the
  uploaded storage object.

Before creating a new Linear issue from an old review, inspect current code and
confirm the finding is still valid.
