# @repo/ai

Sanctioned AI operation layer for the harness template.

This package was generated with `pnpm gen package` and then narrowed into the
AI package shell. Live model calls are supported only through the package-owned
Vercel AI SDK / AI Gateway adapter.

## Scope

This package owns:

- the AI runtime mode and model-profile environment contract;
- current operation kind, mode, and status primitives used by durable ledger
  records;
- AI generation lifecycle audit recorders;
- package-specific typed errors;
- Effect-backed service behavior;
- durable `ai_generations` repository behavior;
- deterministic fake provider behavior;
- Vercel AI Gateway live provider behavior;
- reusable test builders and factories under `src/testing/`;
- future recorded provider adapters.

This package should not own HTTP routes, CLI commands, app process wiring, or
product-specific prompts. Product packages own prompt ids, prompt versions, and
product outputs. `@repo/ai` owns execution, recording, validation, provider
boundaries, and replay seams.

`packages/api` may expose narrow internal smoke routes over this package so
agents can exercise the real auth/API boundary. Those routes should stay
transport adapters and should not grow into an AI playground.

## Service Surface

Use `createAiService` for package behavior. The current shell exposes:

- `checkHealthEffect`;
- `getRuntimeConfigEffect`;
- `generateTextEffect`;
- `generateObjectEffect`.

`generateTextEffect` and `generateObjectEffect` create a pending
`ai_generations` row before provider work, then transition it to `completed` or
`failed`. The service records hashes and redacted metadata, not raw prompts or
raw outputs.

`generateObjectEffect` validates provider output through the supplied
Zod schema boundary and fails with a typed AI error when the output shape is
wrong.

Live or recorded model operations should never bypass the operation ledger.

## Transaction Matrix

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Start text generation | `generateTextEffect` | transactional start phase | `ai_generation`, `audit_event` | none before commit |
| Complete text generation | `generateTextEffect` | external work + transactional completion | `ai_generation`, `audit_event` | provider call and output normalization before completion transaction |
| Fail text generation | `generateTextEffect` | external work + transactional failure | `ai_generation`, `audit_event` | provider/validation failure captured before failure transaction |
| Start object generation | `generateObjectEffect` | transactional start phase | `ai_generation`, `audit_event` | none before commit |
| Complete object generation | `generateObjectEffect` | external work + transactional completion | `ai_generation`, `audit_event` | provider call and schema validation before completion transaction |
| Fail object generation | `generateObjectEffect` | external work + transactional failure | `ai_generation`, `audit_event` | provider/validation failure captured before failure transaction |
| Runtime/config health | `checkHealthEffect`, `getRuntimeConfigEffect` | read-only | none | env/config reads only |

## Audit Events

Generation lifecycle events are required audit events:

- `ai.generation.started`;
- `ai.generation.completed`;
- `ai.generation.failed`.

Started events are recorded before provider work starts. Completed and failed
events are recorded after the durable generation row reaches its terminal
state. Audit failures are not best-effort; they fail the service so agents and
operators can see broken lifecycle history immediately.

## Fake Provider

`AI_MODE=fake` is the default and uses `createFakeAiProvider()` unless a service
caller injects a provider. The fake provider is deterministic and is the
approved test/development primitive for local work and package tests.

Import the fake provider through the explicit testing/development subpath:

```ts
import { createFakeAiProvider } from "@repo/ai/providers/fake"
```

## Live Gateway Provider

`AI_MODE=live` uses `createVercelAiGatewayProvider()` and requires both a
selected model and credentials before any durable generation row is created.

- `AI_GATEWAY_MODEL_PROFILES`: optional JSON object mapping stable profiles to
  AI Gateway `provider/model` ids.
- `AI_GATEWAY_DEFAULT_MODEL`: optional fallback `provider/model` id.
- `AI_GATEWAY_API_KEY`: optional manual Gateway key.
- `VERCEL_OIDC_TOKEN`: optional Vercel OIDC token, normally populated by
  `vercel env pull`.

Product packages still own prompts and output meaning. The live provider only
executes text generation and structured generation calls, maps token usage and
safe provider metadata, and returns typed provider failures.

`AiService.generateObjectEffect` is this package's declared SDK action surface
for semantic structured generation. It is intentionally not a direct mirror of
the AI SDK v7 API; live mode implements it with AI SDK
`generateText({ output: Output.object({ schema }) })`.

## Environment

- `AI_MODE`: optional, defaults to `fake`. Accepted values are `fake`,
  `recorded`, and `live`.
- `AI_MODEL_PROFILE`: optional, defaults to `default`. Profiles are stable
  policy names, not raw provider model ids.
- `AI_GATEWAY_DEFAULT_MODEL`: optional fallback AI Gateway `provider/model` id.
- `AI_GATEWAY_MODEL_PROFILES`: optional JSON map of model profiles to concrete
  AI Gateway `provider/model` ids.
- `AI_GATEWAY_API_KEY`: optional manual AI Gateway key for live mode.
- `VERCEL_OIDC_TOKEN`: optional Vercel OIDC token for live mode.
