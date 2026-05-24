# Hardening Queue

Use this page as the handoff record for package review findings that are not
being fixed immediately. Linear is the active backlog. This file should stay
short and should not duplicate full issue descriptions.

## Current Queue

No active hardening items are currently queued. Add new items in Linear first,
then summarize only the active handoff here.

## Completed Verification

| Issue | Result |
| --- | --- |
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
