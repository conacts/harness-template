# AI Package

`packages/ai` is the sanctioned server-side AI operation layer for the harness
template. Downstream packages should not import provider SDK clients directly
for model calls. They should call `@repo/ai` once the needed operation exists.

For the broader chat and agents direction, read `docs/ai/README.md`. This file
documents the current `packages/ai` contract; the `docs/ai/` directory
documents how AI, chat, agents, streaming, and rendering should fit together.

The package is intentionally still narrow. The current foundation establishes
the package boundary, runtime mode contract, operation vocabulary, typed
errors, Effect service, durable generation repository, fake provider, Vercel AI
Gateway live provider, and test fixtures.

## Boundaries

`packages/ai` owns:

- AI generation lifecycle audit event helpers;
- fake, recorded, and live provider modes;
- model profile policy;
- model operation execution;
- operation recording and replay seams;
- structured output validation;
- redaction hooks;
- AI-specific provider and validation errors.

Product packages own:

- product prompt ids;
- prompt versions;
- product-specific prompt text;
- product outputs and business meaning;
- decisions about when an AI operation is useful.

`packages/db` owns durable AI generation rows. Large AI payloads should go
through a storage adapter rather than living directly in an operation row.

## Modes

- `fake`: deterministic provider behavior for tests, local development, and
  agent workflows.
- `recorded`: replay behavior from committed or generated fixtures.
- `live`: real provider calls through the approved adapter.

The default mode is `fake`.

## Environment

`packages/ai/src/env.ts` owns the package environment contract.

- `AI_MODE`: optional. Accepted values are `fake`, `recorded`, and `live`.
- `AI_MODEL_PROFILE`: optional. Defaults to `default`.
- `AI_GATEWAY_DEFAULT_MODEL`: optional. Concrete `provider/model` id used by
  the live adapter when a profile-specific mapping is not configured.
- `AI_GATEWAY_MODEL_PROFILES`: optional JSON object mapping stable model
  profiles to concrete AI Gateway `provider/model` ids.
- `AI_GATEWAY_API_KEY`: optional. Manual AI Gateway API key for live mode.
- `VERCEL_OIDC_TOKEN`: optional. Vercel OIDC token used by AI Gateway. Local
  development can refresh it with `vercel env pull`.

Model profiles are stable policy names, not raw provider model ids. The live
adapter resolves a concrete model before the `ai_generations` row is created so
the ledger records the exact provider model used for the call.

Example:

```env
AI_MODE=live
AI_MODEL_PROFILE=default
AI_GATEWAY_DEFAULT_MODEL=openai/gpt-5.4
AI_GATEWAY_MODEL_PROFILES={"document-ocr":"anthropic/claude-sonnet-4.6"}
```

Do not place product prompts in environment variables. Product packages own
prompt text, prompt ids, prompt versions, and product-specific output meaning.

## Live Provider

Live calls use the Vercel AI SDK through
`packages/ai/src/providers/vercel-gateway.ts`. No package outside `@repo/ai`
should import `ai`, `@ai-sdk/*`, or provider SDKs for model calls unless a repo
doc explicitly introduces a new provider boundary.

References:

- [AI SDK structured output](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)
- [AI Gateway authentication](https://vercel.com/docs/ai-gateway/authentication)

The live adapter follows the Vercel AI Gateway path:

- `generateText` uses `generateText({ model, prompt })`;
- `generateObject` uses
  `generateText({ model, prompt, output: Output.object({ schema }) })`;
- plain `provider/model` strings are routed by the AI SDK through AI Gateway;
- authentication must be explicit through `AI_GATEWAY_API_KEY` or
  `VERCEL_OIDC_TOKEN`;
- SDK/provider failures are mapped to `AiProviderError`;
- raw prompts, raw outputs, request bodies, response bodies, headers, API keys,
  and cookies are not copied into provider metadata.

`AI_GATEWAY_MODEL_PROFILES` wins over `AI_GATEWAY_DEFAULT_MODEL`. If live mode
does not have a credential and a selected model, the service fails before
creating a generation row.

## Operation Vocabulary

Keep operation kinds limited to implemented service and database behavior:

- `generate_text`;
- `generate_object`.

Future operation kinds such as `classify`, `extract`, `ocr`, and `embed` should
be added only when the service, provider, database check constraint, API schema,
tests, and docs support them end-to-end.

Every live or recorded operation should eventually create a durable operation
row before provider work starts. That row is the resource id used by audit,
evals, debugging, cost accounting, and replay.

## Durable Generation Ledger

`packages/db` owns the `ai_generations` table. `packages/ai` owns the
repository and service that create and transition those records.

The current durable generation schema records:

- organization id;
- optional workspace id;
- optional creating user id;
- operation kind: `generate_text` or `generate_object`;
- status: `pending`, `completed`, or `failed`;
- mode: `fake`, `recorded`, or `live`;
- provider, model, and model profile;
- optional prompt, workflow, request, correlation, and idempotency fields;
- input/output hashes and redacted metadata;
- token usage and latency;
- error code and error message.

Every model call creates the row before provider work starts, then transitions
it to `completed` or `failed`. Fake mode may use in-memory repositories in
tests, but the production service path should not perform unrecorded model
calls.

The default DB-backed service path uses a package-local transaction runner for
generation lifecycle writes:

```text
transaction 1: create pending ai_generation -> audit ai.generation.started
external work: model provider call and output validation
transaction 2a: mark completed -> audit ai.generation.completed
transaction 2b: mark failed -> audit ai.generation.failed
```

Only durable row changes and required audit writes belong in these
transactions. Provider calls, output validation, recorded replay lookup, token
estimation, storage reads, queues, workflows, and other external work must stay
outside the transaction boundary.

Persistence configuration has three explicit modes:

- database mode is the default when `persistenceMode` is omitted and may also
  be selected with `"database"`; it rejects repository, audit-service, and
  lifecycle-runner overrides and makes each generation/audit transition atomic;
- direct mode requires `persistenceMode: "direct"` and accepts optional
  repository and audit-service injection; it performs ordered writes without
  rollback, so a failed audit write can retain the preceding pending,
  completed, or failed generation mutation;
- custom transaction mode requires `persistenceMode: "custom-transaction"`, a
  root repository resolver, and a lifecycle transaction runner. The runner
  supplies its transaction-scoped repository and audit service and therefore
  owns the atomicity guarantee.

Custom mode uses the root repository for authorization-adjacent preflight reads
and repeats workspace ownership authoritatively through the callback-scoped
repository before the pending row is created. Root and callback adapters must
address the same logical store and ownership policy; the service intentionally
does not attempt to infer or reconcile mismatched adapters.

Successful caller-supplied root repository resolution is service-lifetime
memoized, including the in-flight promise. Concurrent operations therefore
share one resolution rather than racing duplicate resolver calls.

Lifecycle callbacks receive a narrowed repository surface containing only the
workspace ownership recheck and generation create, complete, and fail writes.
Provider resolution and calls, model selection, output validation, recorded
replay lookup, provider identity snapshots, lifecycle clocks, generation-id
creation, and root repository resolution stay outside callbacks. Provider name
and mode, timestamps, ids, redacted metadata, and repository inputs are
snapshotted before callback entry. Audit actor/context is captured before any
injected provider, model, root-repository, clock, or id work. Lifecycle dates
are cloned, and caller redacted-input plus provider metadata is recursively
copied into JSON-safe records, so mutation of original references from a custom
runner cannot alter persistence inputs. Invalid caller metadata fails with
`AiInputError` before persistence; invalid provider metadata fails with
`AiProviderError` outside the callback and follows the audited failure
transition with null provider metadata.

## Audit Events

`packages/ai` emits required audit events for generation lifecycle transitions:

- `ai.generation.started`;
- `ai.generation.completed`;
- `ai.generation.failed`.

`ai.generation.started` is recorded after the pending generation row is created
and before provider work starts. On the default DB-backed path, the pending row
and started audit event commit or roll back together. If the started audit event
cannot be recorded, the service fails, the pending row rolls back, and the
provider is not called.

`ai.generation.completed` is recorded when the generation row is completed. On
the default DB-backed path, the completed status and completed audit event
commit or roll back together. If the completed audit event cannot be recorded,
the completed status rolls back.

`ai.generation.failed` is recorded when the generation row is marked failed. On
the default DB-backed path, the failed status and failed audit event commit or
roll back together. When the failure row and audit event commit successfully,
the service returns the original provider or validation failure to the caller.
If the failed audit event cannot be recorded, the service returns the audit
failure and the failed status rolls back.

AI audit metadata may include ids, hashes, operation kind, mode, provider,
model, model profile, token usage, latency, and stable error codes. It must not
include raw prompts, raw provider payloads, raw outputs, documents, headers, API
keys, cookies, or secrets.

## Current Service

`createAiService` currently exposes:

- `checkHealthEffect`;
- `getRuntimeConfigEffect`;
- `generateTextEffect`;
- `generateObjectEffect`.

`generateTextEffect` and `generateObjectEffect` record an `ai_generations`
ledger row before calling the provider. They store prompt/output hashes,
redacted metadata, provider metadata, token usage, latency, and terminal status.
They do not store raw prompt or raw output payloads in the ledger.
Both generation methods require an authorization context and enforce the stable
AI action contract before provider resolution, workspace ownership checks,
durable generation rows, or audit writes. The current action ids are
`ai.generation.text.generate` and `ai.generation.object.generate`; API keys and
users need `ai_generation:create`, while first-party workflow and system actors
must be declared trusted on the action metadata.

`AiService.generateObjectEffect` is the concrete SDK surface declared by the
object-generation action and checked by `pnpm actions:check`. It accepts a Zod schema and fails with
`AiOutputValidationError` when the provider returns the wrong shape. That
failure marks the generation row as failed. The method name is the package's
semantic structured-generation API; live mode implements it through AI SDK v7
`generateText({ output: Output.object({ schema }) })`.

`createAiGenerationReader` is the AI-owned resource-reader boundary for
durable links created by other packages. Its `validateGenerationScopeEffect`
method accepts a generation id, organization id, and exact nullable workspace
id. The repository projects only generation identity and requires all three
scope values to match; organization-only and workspace-scoped generations are
not interchangeable. Missing, foreign-organization, sibling-workspace, and
mixed-nullability inputs all return the same `AiGenerationNotFoundError` so
consumers cannot learn foreign generation details. Consumer packages inject
this reader through structural ports rather than importing the AI repository or
querying `ai_generations` directly. The API composition supplies this reader to
Evidence claims/citations, Chat messages/streams, and Agent steps/tool
invocations. Those consumers first authorize and resolve their enclosing
resource, then pass its organization and exact nullable workspace to the
reader before starting the lifecycle transaction that writes the link and
audit event. Missing composition fails closed.

## API Visibility

`packages/api` exposes the smallest internal AI path needed for agent-visible
smoke checks:

- `POST /ai/generations/text`

The route is protected by the standard `x-api-key` middleware and requires
organization `write` permission as a coarse transport gate. The API adapter then
passes the API key's real permission grants into `packages/ai`, where the
service enforces `ai.generation.text.generate` and requires
`ai_generation:create` before any ledger row or provider work starts. The route
accepts an organization id, prompt, optional workspace id, optional model
profile, and optional request/correlation ids. It returns the generated text
plus a serialized `ai_generations` ledger row.

This route is intentionally not an AI playground. It exists to prove that
agents can exercise the AI package through the real API/auth/error boundary.
Product prompts, product-specific structured outputs, OCR flows, and user-facing
AI experiences should live in product packages and get their own focused API
routes when the use case exists.

## Document Consumer

`packages/documents` is the first consumer of the AI package. Its explicit
`@repo/documents/parsers/ai-extraction` entry point publishes
`createAiExtractionDocumentParser`. The parser calls an injected `AiService`
or lazily resolves the default AI service when parsing begins, records an
`ai_generations` row, and returns document parser chunks for the normal
document parse-run lifecycle to persist. Importing the provider-free
`@repo/documents/core` lifecycle does not evaluate AI environment.

That parser is a seam, not a finished OCR product. It uses the generic prompt id
`documents.ai_extraction`, remains fake-first for development and tests, and
maps AI failures into document parser failures so parse runs can be marked
failed through `packages/documents`.

## Fake Provider

The fake provider is the default primitive for tests and local development.
When `AI_MODE=fake`, `createAiService` uses `createFakeAiProvider()` unless a
provider is explicitly injected.

The fake provider is deterministic:

- text generation returns a stable response derived from the prompt hash and
  model profile;
- object generation returns a stable object with `result`, `modelProfile`, and
  `promptHash`;
- token usage is estimated deterministically from whitespace-separated words.

`AI_MODE=live` uses the Vercel AI Gateway adapter. `AI_MODE=recorded` still
fails loudly unless the caller injects a provider adapter. That prevents replay
semantics from being implied before recorded fixtures exist.
