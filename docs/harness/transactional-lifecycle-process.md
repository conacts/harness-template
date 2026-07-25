# Transactional Lifecycle Process

Use this process when a package owns durable product state and a lifecycle
transition might need all-or-nothing audit. The goal is not to make every
service transactional. The goal is to make the transitions that matter
mechanically obvious, testable, and safe.

The reference implementations are:

- `packages/evidence/src/service/transactions/` for claim creation, citation
  attachment, and support-status transitions that coordinate evidence rows and
  required audit events.
- `packages/documents/src/service/transactions/` for document creation, version
  creation, and parse-run start, completion, and failure transitions that
  coordinate document state, chunks, source spans, and required audit events.
- `packages/connectors/src/service/transactions/` for connection, health,
  sync-job, resource, cursor, and fetched-artifact transitions that coordinate
  Connector rows and required audit while leaving provider, Storage, and
  Documents work outside the transaction.
- `packages/exports/src/service/transactions/` for export creation, completion,
  and failure transitions that coordinate Export rows and required Audit while
  leaving rendering, Storage provider work, and cleanup compensation outside
  the transaction.
- `packages/ai/src/service/transactions/` for generation start, completion,
  and failure transitions that coordinate the AI generation ledger and required
  audit events.
- `packages/workspaces/src/service/transactions/` for workspace create, update,
  and delete transitions that coordinate workspace rows and required audit
  events while leaving queue publishing after commit.
- `packages/payments/src/service/transactions/` for billing customer,
  checkout-session, and subscription-snapshot transitions that coordinate
  billing rows and required audit events while leaving Stripe provider calls
  outside the transaction.
- `packages/chat/src/service/transactions/` for chat, participant, message,
  citation, and stream lifecycle transitions that coordinate durable chat
  ledger rows and required audit events while leaving Chat SDK/runtime work
  outside the transaction.
- `packages/agents/src/service/transactions/` for agent profile, run, step,
  tool invocation, approval, and artifact ledger transitions that coordinate
  durable agent rows and required audit events while leaving AI SDK runtime work
  and product tool execution outside the transaction.

## Non-Negotiable Rules

Keep these rules intact before applying this structure to another package:

1. Do not add blanket transactions.

   Add `service/transactions/` only when a package has a concrete lifecycle
   transition where product rows and required audit must commit or roll back
   together.

2. Model one transition per transaction.

   A transaction can write multiple rows, but it must represent one
   authoritative product state transition. Split functions that mutate multiple
   unrelated lifecycles.

3. Keep repositories boring.

   Repositories accept executors. They do not open transactions, import
   transaction runners, emit audit, call providers, or decide lifecycle policy.

4. Keep external work outside.

   Never hold a database transaction open across AI calls, storage bytes,
   parser execution, Stripe, email, queues, workflow starts, webhook calls, or
   provider SDK calls.

5. Let audit follow ownership.

   The package that owns the product lifecycle transition owns the required
   audit write. Audit does not decide where the transaction lives.

6. Name the persistence mode at the composition boundary.

   Keep the zero-option production path concise, but make custom transaction
   runners and direct/non-atomic composition explicit. Do not infer a rollback
   downgrade from the presence of a repository or audit override.

7. Document non-atomic choices.

   If a lifecycle remains fail-loud/non-atomic, the package doc must say so and
   explain why the row without audit is acceptable for now.

8. Test rollback before expanding.

   Add DB-backed tests for success and audit-failure rollback before migrating
   the next lifecycle transition.

9. Protect import boundaries.

   Transaction runners must not import provider, parser, storage, AI runtime,
   queue, workflow, email, Stripe, or webhook code.

10. Prefer small transaction phases.

    Long workflows should become multiple short transactions with external work
    between them.

## Persistence Composition Modes

Transaction-aware service factories use this vocabulary:

| Mode | Construction contract | Guarantee |
| --- | --- | --- |
| Default database transaction (`database`) | The zero-option production path constructs the owner repository and required audit repository from the same database transaction executor. | Owner state and required audit commit or roll back together. |
| Explicit custom transaction (`custom-transaction`) | The caller supplies one lifecycle transaction runner and owns its repository/audit construction. | The caller must test and document the runner's atomicity. Call it atomic only when every participating write joins the same transaction or equivalent unit. |
| Explicit direct/non-atomic composition (`direct`) | The caller deliberately supplies or resolves repositories and services without opening a lifecycle transaction. | Failures remain typed and fail loudly, but writes completed before a later failure may remain. |

A package does not need to expose every mode merely for symmetry. Every custom
composition it does expose must make its semantics visible in the type surface.
Repository or audit overrides must not silently select direct mode. Memory
tests and deliberately non-atomic adapters may use direct mode, but the call
site must opt into that tradeoff. The Documents service uses
`persistenceMode` with the canonical discriminator values shown above; another
package may choose a package-local shape while preserving the same meanings.
Documents custom-transaction composition requires both its lifecycle runner and
a stable root repository resolver because read methods remain outside the
runner. That root view must reflect the same logical Documents store supplied
to lifecycle callbacks.

Workspaces uses the standard three modes. Its default database runner constructs
workspace, audit, and outbox repositories from the same transaction executor.
Its direct mode accepts a workspace repository and outbox repository only as a
pair. Its custom-transaction mode additionally requires both root repository
resolvers because access checks happen before the transaction and outbox
dispatch happens after commit; those views must reflect the stores owned by the
custom runner.

Connectors also uses the standard three modes. Its default database runner
constructs Connector and Audit repositories from one transaction executor. Its
direct mode is explicit and non-atomic. Its custom-transaction mode requires a
stable root Connector repository resolver in addition to the runner because
provider workflows read owner state before and after short lifecycle
transactions. That root view must reflect the same logical store supplied by
the runner. The runner supplies transaction-scoped Audit; the caller owns and
must prove any custom atomicity claim. Provider calls, Storage operations, and
Documents operations remain outside the Connector transaction in every mode.

Evidence uses the standard three modes. Its default database runner constructs
Evidence and Audit repositories from one transaction executor. Its direct mode
is explicit, fail-loud, and non-atomic, so an Evidence write may remain when a
later required Audit write fails. Direct composition must return one stable
logical Evidence store from every root repository resolution because the
service can read before a mutation and resolve the repository again inside its
callback. Its custom-transaction mode has the same stable-root requirement and
additionally requires that view to reflect the logical store supplied by the
runner. The runner supplies transaction-scoped Audit; the caller owns and must
prove any custom atomicity claim. AI generation owner validation remains
outside lifecycle callbacks. The Documents-owned citation-source projection
stays inside citation callbacks through the transaction-scoped Evidence
repository rather than a direct Documents service import.

Exports uses the standard three modes. Its default database runner constructs
Export and Audit repositories from one transaction executor for create,
complete, and fail transitions. Direct mode is explicit,
fail-loud/non-atomic, so a preceding Export row or completed Storage link may
remain after required Audit fails. Custom-transaction mode requires a stable
root Export repository view aligned with the logical store supplied by the
runner; logical alignment does not require the same adapter object. The runner
supplies required Audit and a repository surface narrowed to lifecycle reads,
writes, and workspace ownership. Root reads and completion-failure cleanup,
source validation, rendering, and Storage provider operations remain outside
the callback in every mode.

The Drizzle Export repository's Storage-owned completion eligibility predicate
is a deliberate SQL-only exception. It uses the active transaction executor to
guard the Export update against organization, status, purpose, byte-size, and
checksum mismatch without invoking the Storage service or a provider. This
keeps mutable eligibility race-free without widening lifecycle transaction
ownership.

AI uses the standard three modes. Omitting `persistenceMode` selects `database`,
whose runner constructs AI generation and Audit repositories from the same
transaction executor. Explicit `direct` mode is fail-loud but non-atomic, so a
generation write can remain when required Audit fails. Explicit
`custom-transaction` mode requires a stable root AI repository resolver and a
caller-owned lifecycle runner that supplies callback-scoped AI and Audit
dependencies.

Direct and custom composition must observe one aligned logical AI generation
store and workspace-ownership policy, although root and callback adapters need
not be the same object. Lifecycle callbacks are limited to authoritative
workspace ownership plus generation create, complete, and fail writes. Provider
resolution and identity, model selection and execution, output validation,
recorded replay lookup, clocks, generation ids, root resolution, and caller
input traversal remain outside the callback in every mode.

Payments uses the standard three modes. Omitting `persistenceMode` selects
`database`, whose runner constructs Payments and Audit repositories from the
same transaction executor. Explicit `direct` mode is fail-loud but non-atomic,
so a billing write can remain when required Audit fails. Explicit
`custom-transaction` mode requires a stable root Payments repository resolver
and a caller-owned lifecycle runner that supplies callback-scoped Payments and
Audit dependencies.

Direct and custom composition must observe one aligned logical Payments store,
although root and callback adapters need not be the same object. Lifecycle
callbacks are narrowed to the reads and writes required by customer, checkout,
completion, and subscription transitions. Organization preflight, input
preparation, Stripe calls, provider-attempt claim/release, provider identity
attachment, and recovery remain outside the callback in every mode.

Chat uses the standard three modes. Omitting `persistenceMode` selects
`database`, where the package runner constructs Chat and Audit repositories
from one transaction executor. Explicit `direct` mode is fail-loud but
non-atomic, so a Chat write remains if a later required Audit write fails.
Explicit `custom-transaction` mode requires `getRepository` and
`runLifecycleTransactionEffect`; its runner supplies transaction-scoped Chat
and Audit dependencies, and the caller owns and must prove atomicity.

Direct and custom composition must return one stable root Chat logical store.
The root and callback repositories may be different adapter objects, but their
views must remain aligned. Lifecycle callbacks receive a narrowed repository
surface for audited transitions. General transcript/list reads and unaudited
attachment writes use the root repository in every mode.

Citation recording is deliberately two-phase: authorize; preflight the Chat,
message, and workspace through the root Chat repository and validate the
message part index; validate the linked owner through Documents, Evidence, or
Storage; enter the lifecycle callback; repeat authoritative Chat, message, and
workspace checks and message part-index validation; then write the citation and
required Audit event. Execution-link validation, Chat SDK work, AI and agent
execution, provider calls, queues, workflows, and webhooks remain outside the
callback.

Agents uses the standard three modes. Omitting `persistenceMode` selects
`database`, whose runner constructs Agents and Audit repositories from the same
transaction executor. Explicit `direct` mode is fail-loud but non-atomic, so an
Agents ledger write can remain when a later required Audit write fails. Explicit
`custom-transaction` mode requires `getRepository` and
`runLifecycleTransactionEffect`; the runner supplies callback-scoped Agents and
Audit dependencies, and the caller owns and must prove any atomicity claim.

Direct and custom composition must return one stable root Agents logical store.
The root and callback repositories may be different adapter objects, but their
views must stay aligned because owner/link preflight can read a run before the
lifecycle callback repeats the authoritative Agents checks.

Agents lifecycle callbacks are limited to authoritative Agents organization,
workspace, access, status, permission-snapshot, and relationship checks; the
owning profile, run, snapshot, step, invocation, approval, or artifact writes;
and required Audit. Tool descriptor resolution, AI generation
owner validation, Chat and artifact link-owner validation, AI SDK/runtime work,
model calls, product-tool execution, Chat commits, Storage work, providers,
queues, workflows, and webhooks remain outside the callback in every mode.
Captured, already-validated descriptor and link scope may be used for local
policy and row construction without calling those external boundaries.
The service injects only its configured approval-identity and tool-invocation
ID factories alongside the transaction resources. Those local factories run
after authoritative checks confirm that a new ledger row is required, so
rejected requests and idempotent replays do not consume identities.

## The Deciding Question

Ask one question before adding transaction code:

> Which package owns the single product state transition being made
> authoritative?

Put the transaction runner in that package under `src/service/transactions/`.
Audit, outbox, and ledger writes follow the owning transition. They do not
decide ownership.

If a function edits multiple unrelated lifecycles, split it. A transaction can
coordinate multiple row writes, but it should still represent one product state
transition.

## What Belongs In The Transaction

A transaction runner should contain only database writes needed for the one
authoritative lifecycle transition:

- product row inserts or updates;
- required audit event inserts;
- ledger rows owned by the same transition;
- future outbox rows for post-commit fan-out.

It must not contain external work:

- provider SDK calls;
- storage reads or writes;
- parser execution;
- AI generation;
- queue publishing;
- workflow starts;
- email delivery;
- Stripe calls;
- webhooks.

Do external work before or after the transaction. If post-commit fan-out must
be reliable, write an outbox row inside the transaction and dispatch it after
commit.

## Package Shape

Add this folder only when a real transaction-aware transition exists:

```text
packages/<owner>/src/service/transactions/
  database.ts
  direct.ts
  factory.ts
  types.ts
  index.ts
```

`database.ts` creates package repositories and required audit services from the
same transaction executor.

`direct.ts` implements explicit direct/non-atomic composition for memory
repositories, custom repositories, and test audit services. It does not open a
database transaction.

`factory.ts` branches on an explicit mode discriminator. The zero-option path
may select the default database transaction, but custom dependencies must not
change persistence semantics through boolean or truthiness inference.

`types.ts` exports one runner type such as:

```ts
export type Run<Package>LifecycleTransactionEffect = <A, E>(
  run: (dependencies: {
    readonly auditService: AuditService
    readonly repository: PackageRepository
  }) => Effect.Effect<A, E>
) => Effect.Effect<A, E | PackageRepositoryError>
```

The package service dependencies should receive the runner:

```ts
type PackageServiceDependencies = {
  readonly resolveRepositoryEffect: () => Effect.Effect<PackageRepository, PackageRepositoryError>
  readonly runLifecycleTransactionEffect: RunPackageLifecycleTransactionEffect
}
```

Repositories stay boring. They accept transaction-capable executors, but they
do not import or open transaction runners.

## Migration Sequence

Use this order when upgrading an existing package:

1. Map lifecycle transitions.

   List the service methods that mutate durable state. For each method, name
   the one product state transition it represents.

2. Classify each transition.

   Mark each transition as:

   - `transactional`: product rows and required audit must commit or roll back
     together;
   - `fail-loud/non-atomic`: audit failure fails the service call, but a
     persisted row without audit is acceptable for now;
   - `external-work-only`: no DB transaction belongs here.

3. Make the repository executor-compatible.

   The Drizzle repository should accept the default database executor and the
   transaction executor. Add a guard test like:

   ```ts
   runDatabaseTransactionEffect((transaction) =>
     Effect.sync(() => createDrizzlePackageRepository(transaction))
   )
   ```

4. Add `service/transactions/`.

   Mirror the evidence/documents runner shape. The DB runner should construct
   every repository and required audit service from the same transaction
   executor.

5. Inject the runner into service dependencies.

   Preserve the zero-option default database transaction. Model a caller-owned
   runner as explicit custom transaction mode and custom repositories or audit
   services without a runner as explicit direct/non-atomic mode. Do not infer
   the mode from optional dependency fields. If owner reads occur outside the
   runner callback, require the custom mode to expose a stable root repository
   view aligned with the store supplied by the runner.

6. Move one lifecycle transition at a time.

   Keep validation and external work outside the transaction. Put only the row
   changes and required audit write inside the runner callback.

7. Add rollback tests before continuing.

   Do not migrate the next transition until success and rollback behavior is
   covered for the current one.

8. Document the decisions.

   Update the package doc with which transitions are transactional, which remain
   fail-loud/non-atomic, and which external work is explicitly excluded.

## Test Matrix

For every transaction-aware lifecycle transition, add DB-backed integration
tests that prove:

- success commits product rows and required audit together;
- required audit failure rolls back the product rows;
- downstream fan-out does not run when the transaction rolls back, once fan-out
  exists;
- external/provider work is not imported or executed inside the transaction.

For transitions that remain fail-loud/non-atomic, add or keep tests proving:

- audit success is recorded on the normal path;
- audit failure fails the service call;
- any accepted non-atomic behavior is documented in the package doc.

Fast service unit tests should keep using memory repositories and package-local
testing helpers. DB-backed rollback behavior belongs in `*.int.test.ts`.

## Review Checklist

Before committing a transaction migration, check:

- The transaction runner lives in `packages/<owner>/src/service/transactions/`.
- No repository imports `runDatabaseTransactionEffect`.
- No transaction runner imports provider, storage, parser, AI, queue, workflow,
  email, Stripe, or webhook code.
- The service dependency object receives `runLifecycleTransactionEffect`.
- Every custom persistence composition selects an explicit custom-transaction
  or direct/non-atomic mode.
- DB-backed tests prove commit and rollback.
- Package docs name transactional and non-atomic transitions.
- `pnpm architecture:check` passes.

## Example: Documents

Documents lifecycle work is intentionally split into small transitions:

```text
transaction 1: create document -> audit document.created
transaction 2: create document version -> audit document.version.created
transaction 3: create running parse run -> audit document.parse.started
external work: storage read, parser execution, AI extraction if used
transaction 4a: insert chunks/source spans -> mark completed -> audit document.parse.completed
transaction 4b: mark failed -> audit document.parse.failed
```

Upload-backed document versions validate storage metadata before opening the
transaction. The transaction writes only the document-version row and required
`document.version.created` audit event; storage bytes and provider calls stay
outside.

## Example: Evidence

Evidence writes are short support lifecycle transitions:

```text
transaction 1: create claim -> audit evidence.claim.created
transaction 2: attach citation -> audit evidence.citation.attached
transaction 3: update support status -> audit evidence.claim.support_status.updated
```

Evidence transaction runners should only read/write local evidence, query the
Documents-owned citation-source projection through the transaction-scoped
Evidence repository, and record the required audit event. AI generation owner
validation happens before the lifecycle callback. AI support scoring, document
parsing, exports, evals, provider calls, queues, and workflow starts stay
outside these transactions.

## Example: Exports

Export generation is split around renderer and Storage work:

```text
transaction 1: create pending export -> audit export.created
external work: render -> reserve Storage object -> upload bytes
transaction 2a: link completed export -> audit export.completed
transaction 2b: mark export failed -> audit export.failed
post-failure compensation after upload + completion failure:
  root completion check
    -> persist export_storage_cleanup_request
    -> delete Storage bytes
    -> mark cleanup completed or retryable
```

Transaction 2b applies when rendering or Storage work fails after the pending
Export was created. When upload succeeds but transaction 2a fails, Exports
preserves that completion failure and performs the separate root compensation
sequence instead of holding the lifecycle transaction open across Storage
deletion.

The database-mode completion callback may use Storage's pure SQL eligibility
predicate inside the guarded Export update. No renderer or Storage provider
service enters the callback. Direct mode preserves this sequence without
opening lifecycle transactions, and custom-transaction mode delegates only the
short lifecycle callbacks to the caller-owned runner.

## Example: AI

AI generation work is also split into short lifecycle transitions:

```text
transaction 1: create pending ai_generation -> audit ai.generation.started
external work: model provider call and output validation
transaction 2a: mark completed -> audit ai.generation.completed
transaction 2b: mark failed -> audit ai.generation.failed
```

The failed transition commits the failed ledger state and failed audit event
first, then returns the original provider or validation error to the caller.
If the required failed audit write fails, the failed ledger state rolls back and
the service returns the audit failure.

The zero-option AI service selects the package-owned database runner. Explicit
direct mode preserves typed fail-loud behavior without promising rollback.
Explicit custom-transaction mode delegates atomicity to the caller's runner and
requires an aligned root repository for preflight authorization and recorded
replay reads. The callback repository exposes only authoritative workspace
ownership and generation lifecycle persistence; provider/model work, output
validation, clocks, ids, and root reads stay outside.

## Example: Workspaces

Workspace mutations are short app-owned state transitions:

```text
transaction 1: create workspace -> audit workspace.created
post-commit fan-out: publish workspace.created queue event
transaction 2: update workspace -> audit workspace.updated
transaction 3: delete workspace -> audit workspace.deleted
```

Queue publishing is deliberately outside the creation transaction. If queue
publishing fails, the workspace row and required audit event remain committed,
the outbox row becomes retryable, and the service returns the committed
workspace. The default database runner binds workspace state, audit history,
and outbox intent to the same transaction; DB-backed tests force a later outbox
write to fail and prove the preceding workspace and audit inserts both roll
back.

## Example: Payments

Billing record writes are short lifecycle transitions:

```text
transaction 1: create billing_customer -> audit billing.customer.created
transaction 2: create billing_checkout_session -> audit billing.checkout.started
transaction 3: mark checkout completed -> audit billing.checkout.completed
transaction 4: upsert billing_subscription -> audit billing.subscription.updated
```

Stripe provider calls, webhook verification, customer portal sessions, and
checkout-session creation against Stripe must not run inside these
transactions. The transaction runner persists safe local billing state and
required audit events only.

The zero-option Payments service selects the package-owned database runner.
Explicit direct mode retains typed fail-loud behavior without promising
rollback. Explicit custom-transaction mode delegates atomicity to the caller's
runner and requires an aligned root repository for preflight and post-commit
provider recovery. Callback repositories expose only lifecycle persistence;
input preparation, Stripe, and recovery stay outside.

## Example: Chat

Chat ledger writes are short transcript lifecycle transitions:

```text
transaction 1: create chat -> audit chat.created
transaction 2: archive chat -> audit chat.archived
transaction 3: add participant -> audit chat.participant.added
transaction 4: post message -> audit chat.message.posted
transaction 5: record citation -> audit chat.citation.recorded
transaction 6a: start stream -> audit chat.stream.started
transaction 6b: complete stream -> audit chat.stream.completed
transaction 6c: fail stream -> audit chat.stream.failed
transaction 6d: cancel stream -> audit chat.stream.canceled
```

Chat SDK platform adapters, AI model calls, agent runtime loops, and webhook
handling must stay outside these transactions. Stream rows are mutable runtime
lifecycle records; committed chat messages remain append-only. Message
attachments remain unaudited root-repository writes in every persistence mode.

The zero-option Chat service uses the package-owned `database` runner. Explicit
`direct` mode still fails loudly on required Audit errors but is non-atomic: a
completed Chat write is retained when the later Audit write fails. Explicit
`custom-transaction` mode delegates atomicity to the caller's runner, which
must supply transaction-scoped Chat and Audit dependencies. Direct and custom
composition must share one stable root Chat logical store with the runner,
although the root and lifecycle-callback adapters need not be the same object.

Only the Chat reads and writes needed for audited transitions are available in
the lifecycle callback. Citation recording authorizes and preflights the root
Chat/message/workspace view, validates the message part index, and performs
Documents/Evidence/Storage owner validation. It then enters the callback for
authoritative Chat/message/workspace rechecks, message part-index revalidation,
the citation write, and required Audit. Execution-link validation, SDK, AI,
Agent, provider, queue, workflow, and webhook work remains outside the callback.

## Example: Agents

Agent ledger writes are short delegated-work lifecycle transitions:

```text
transaction 1: create profile -> audit agent.profile.created
transaction 2: start run + permission snapshot -> audit agent.run.started
transaction 3: record run step -> audit agent.run.step.recorded
transaction 4: record tool invocation -> audit agent.tool.invoked
transaction 5: request approval -> audit agent.approval.requested
transaction 6: resolve approval -> audit agent.approval.resolved
transaction 7: record artifact -> audit agent.artifact.recorded
transaction 8a: complete run -> audit agent.run.completed
transaction 8b: fail run -> audit agent.run.failed
transaction 8c: cancel run -> audit agent.run.canceled
```

AI SDK agent loops, model calls, product tool execution, chat message commits,
storage operations, workflows, queues, and provider SDK calls must stay outside
these transactions. The transaction runner persists safe local agent ledger
state and required audit events only.

## Commands

Run focused checks first:

```bash
pnpm --filter <package> test:unit
pnpm --filter <package> test:int
pnpm --filter <package> typecheck
pnpm --filter <package> build
pnpm architecture:check
```

When the package is consumed by API adapters, also run:

```bash
pnpm --filter @repo/api typecheck
pnpm --filter @repo/api build
```
