# Database Standard

The repository uses Drizzle in `packages/db` for schema, migrations, and the
database client.

## Commands

Run `pnpm runtime:setup` before database commands so the current worktree has a resolved
`DATABASE_URL`.

```bash
pnpm db:setup
pnpm db:generate
pnpm db:generate:updated-at
pnpm db:migrate
pnpm db:studio
```

`pnpm db:setup` is idempotent. It runs `pnpm runtime:setup`, creates the current
worktree database on the configured local Postgres server if it is missing, and
applies Drizzle migrations. It refuses remote Postgres hosts because worktree
database provisioning is local-only.

`pnpm dev` starts the API, product app, and marketing web app through the root
lifecycle supervisor, Turbo, and portless. `pnpm dev:all` also starts React
Email preview and Drizzle Studio. The lower-level `pnpm dev:services` and
`pnpm dev:services:all` commands run the same service sets without the
lifecycle wrapper. These commands load `.harness/local/resolved.env` and fail
loudly when that file is missing.

Use `pnpm run doctor` to check whether the selected Postgres server, derived
worktree database, and Drizzle migration state are ready. The harness does not
discover or choose a Postgres port for the developer. If Postgres is
unreachable, doctor reports a `postgres.recommendedFix` array. The setup command
also prints the redacted URL it tried and points developers to Docker/local
Postgres, alternate local ports, and root `.env.local` `HARNESS_POSTGRES_URL`
overrides.

`packages/db/src/env.ts` owns the database environment contract through T3 Env.
Database scripts should import that file instead of reading `process.env`
directly.

## Import Contract

Keep database imports explicit so a harmless schema import never opens a
Postgres connection.

- Use `@repo/db/schema` for table definitions and inferred Drizzle model types.
- Use `@repo/db/client` only in code that intentionally needs the live Drizzle
  client or `pg` pool.
- Use `@repo/db/testing` for builders and factories in tests.
- Avoid importing from the root `@repo/db` package in application code. The root
  export is schema-only and must stay free of runtime environment validation.

`@repo/db/client` uses a small fixed connection pool for local parallel
development. Do not add environment variables for pool sizing until a real
deployment or local workflow needs that control.

## Schema

Keep schema files in `packages/db/src/schema`. Split tables into focused files
and re-export them from `packages/db/src/schema/index.ts` so Drizzle Kit and
application code share the same entrypoint.

Each table file should export table-local Drizzle types next to the table
definition. For example, `workspaces.ts` exports `Workspace` and `WorkspaceInsert`.
Prefer these exported types over re-inferring models in downstream packages.

The initial identity schema follows Better Auth model names:

- `user`
- `account`
- `session`
- `verification`
- `organization`
- `member`
- `invitation`
- `apikey`
- `rateLimit` (stored as `rate_limit`)

Better Auth owns user, organization, member, session, and API key behavior.
It also owns the persistent global request-rate counters in `rate_limit`.
Application-specific tables should reference these canonical tables instead of
creating parallel identity models.

`ingress_rate_limit` is separate infrastructure owned by the shared API ingress
middleware. It stores fixed-window counters for hashed, route-class-namespaced
client identities. Production API instances reclaim one expired bucket through
a bounded autocommit statement before atomically updating the current counter.
Keep `window_expires_at` indexed so cleanup remains bounded; do not reuse Better
Auth's `rate_limit` table for this policy.

Application-specific CRUD belongs with the domain that owns the behavior, not in
`packages/db` by default. Promote shared database helpers into `packages/db`
only when they are genuinely reusable infrastructure.

`workspace_outbox_event` stores the first package-owned durable fan-out slice
for workspace creation. `packages/db` owns the table and migration, while
`packages/workspaces` owns enqueueing, dispatch, retry state, and queue
idempotency behavior for `workspace.created`.

Use `@repo/db/postgres-errors` when repository code needs to classify expected
Postgres SQLSTATE failures. Domain repositories should translate expected
constraint failures, such as unique conflicts, into typed domain errors instead
of returning generic repository failures that become API `500`s.

`storage_object` is the template-level object metadata table. `packages/db` owns
the table and migration, while `packages/storage` owns the repository and
service that reserve and transition storage-object lifecycle state. Domain
packages should reference storage object IDs instead of writing provider object
metadata directly.

Storage metadata has database-level checks for owner/provider/status/visibility
and purpose values, non-empty object keys and content types, non-negative byte
sizes, and organization-owner consistency. Keep those constraints aligned with
the storage package constants when adding lifecycle states or providers.
`storage_object.upload_attempted_at` is the conservative durable marker written
before a provider upload; a pending row with that timestamp must use the
Storage-owned repair path instead of byte-free reservation deletion. It also
anchors the bounded upload-settlement lease: repair keeps an unsettled row
nonterminal while the lease is live and may delete-and-tombstone it after the
provider deadline plus settlement grace expires.
`storage_object.upload_settled_at` is written immediately after the provider
upload resolves or rejects. Repair may delete and tombstone possible bytes only
when that timestamp proves an in-flight uploader cannot write after deletion;
otherwise the row remains discoverable for a later settled repair.
Migration `0014_blushing_frightful_four` stamps pre-settlement attempted rows at
migration time because they predate the new settlement field.
Migration `0013_supreme_exodus` also stamps pre-marker pending rows at migration
time. Their earlier provider outcome is unknowable, so the timestamp is an
ambiguity sentinel that requires repair rather than proof of the actual upload
time.

`document`, `document_version`, `document_parse_run`, `document_chunk`, and
`document_source_span` are the template-level artifact workflow tables.
`packages/db` owns the schema and migration, while `packages/documents` owns the
repository and service that operate on those tables. Document versions may
reference `storage_object.id`, but document lifecycle and parser state belongs
to `packages/documents`, not `packages/storage` or `packages/db`.

`ai_generations` is the durable AI generation ledger. `packages/db` owns the
table and migration, while `packages/ai` owns the repository and service that
create and transition generation records. The table captures organization,
workspace, and user linkage; `generate_text` and `generate_object` operation
kinds; fake, recorded, and live modes; provider/model/profile fields; token
usage; redacted input/output metadata; and failure summaries. No server-side
model call should bypass this ledger once the AI service slice owns live or
recorded execution.

`chat`, `chat_participant`, `chat_message`,
`chat_message_attachment`, `chat_message_citation`, and
`chat_stream` are the durable AI chat ledger. `packages/db` owns
the schema and migration, while `packages/chat` owns repositories and services.
Chats are organization-scoped and owned by a single user. A chat
can be private or visible to the organization, and organization-visible
continuation should use `forked_from_chat_id` rather than multi-user
editing until that feature is intentionally designed. Committed chat
messages are append-only records with JSON message parts; mutable streaming
state belongs in `chat_stream` until the assistant message is completed.

`agent_profile`, `agent_run`, `agent_permission_snapshot`, `agent_run_step`,
`agent_tool_invocation`, `agent_approval_request`, and `agent_artifact` are the
durable delegated-work ledger. `packages/db` owns the schema and migration,
while `packages/agents` owns repositories and services. Agent runs are
organization-scoped, may optionally point at a workspace, and may reference a
chat, trigger message, or chat stream when the run is attached
to chat. Chat records keep loose `agent_run_id` text links so the transcript
ledger does not depend on the agents package; the agents ledger owns foreign
keys back to chat when an execution is chat-initiated. Permission snapshots,
allowed tool ids, approval policy, budgets, tool invocations, run steps, and
artifacts should explain what delegated work was allowed and what happened
without storing raw provider bodies, secrets, or large customer payloads.

`connector_connection`, `connector_sync_job`, `connector_sync_cursor`,
`connector_external_resource`, and `connector_external_artifact` are the durable
external-ingestion ledger. `packages/db` owns the schema and migration, while
`packages/connectors` owns repositories, services, audit, and transaction
semantics. Connector records store provider-safe metadata and stable credential
references only; raw OAuth tokens, API keys, provider secrets, fetched bytes,
storage object state, document parsing, and evidence citations belong outside
these tables.

`billing_customer`, `billing_checkout_session`, and `billing_subscription` are
the durable billing foundation. `packages/db` owns the schema and migration,
while `packages/payments` owns future repositories and services. Billing records
are organization-scoped Stripe snapshots and ledgers. They should capture safe
provider identifiers, status, idempotency keys, redacted metadata, and lifecycle
timestamps without storing card data, Stripe secrets, raw webhook bodies, or
full provider request payloads. Product-specific plans, entitlements, limits,
pricing-page UI, invoices, and webhook route behavior should stay outside the
base schema until a real product flow needs them.
The partial hosted-intent index permits at most one authoritative pending
Checkout intent per organization/provider, and `provider_attempt_started_at`
is the Payments-owned lease marker that serializes provider entry without
moving Stripe work into a database transaction. Migration `0015_cool_backlash`
preserves every pending hosted intent left by the pre-constraint race. It
deterministically marks only the newest row authoritative and leaves older
ambiguous rows pending, provider-addressable, and available for webhook
reconciliation. Payments reads those preserved rows as new-checkout blockers
ahead of the authoritative claim, while the index excludes them and prevents a
second authoritative claim.

Tables with an `updated_at` column are maintained by the database through the
shared `set_updated_at` trigger function. Do not set `updatedAt` manually in
every repository update unless a specific write path intentionally needs to
override the database-managed value.

When regenerating a fresh migration baseline, run
`pnpm db:generate:updated-at` after creating the custom updated-at migration.
The command introspects the Drizzle schema and rewrites
`packages/db/migrations/0001_set_updated_at_triggers.sql` with triggers for
every table that exposes an `updatedAt` column.

For incremental schema additions, add the new table's trigger to the generated
migration after the table exists. The package-local unit test scans all SQL
migrations and fails if any current `updatedAt` table lacks a trigger.

## Testing

Use `@repo/db/testing` for deterministic factories, fluent builders, and shared
cleanup helpers. Default factory IDs should mirror production ID shape, while
slugs should remain URL-safe.

When a test creates users, organizations, workspaces, API keys, sessions, or
related Better Auth records, prefer `cleanupTestDatabaseResources` over custom
ad hoc delete sequences.
