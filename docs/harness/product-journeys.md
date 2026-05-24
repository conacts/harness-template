# Product Journeys

Product Journeys are executable proofs that a product works as a business
system. They replace vague end-to-end examples with deterministic flows that
agents can run locally through the harness.

The eventual package name should be `@repo/journeys`. The concept is broader
than user journeys because many important flows are system, agent, API, or
workflow initiated. The journey should still read like a real customer outcome.

## Goal

The goal of Product Journeys is to make the full application locally
simulatable without browser or desktop automation.

A journey should prove:

- the product action can be invoked through API, CLI, SDK, or harness code;
- the required state is persisted correctly;
- audit events are emitted when lifecycle state changes;
- generated artifacts, documents, messages, or agent steps are inspectable;
- the final business outcome is true, not just that one endpoint returned 200.

For SEC-1, a journey might prove:

```text
create organization
create workspace
upload evidence
parse evidence
import questionnaire
generate cited answers
approve one answer
export response packet
verify audit timeline
```

That is different from a route test. A route test proves an adapter. A product
journey proves the application behavior users are buying.

## Package Boundary

`packages/journeys` should own reusable journey infrastructure:

- journey definition helpers;
- fixture and actor setup helpers;
- API, CLI, SDK, and harness clients used by journeys;
- journey step result types;
- assertion helpers for audit, database state, files, documents, AI generations,
  chat transcripts, agent runs, and exported artifacts;
- deterministic fake-provider wiring for local runs;
- machine-readable journey reports for debugging agent work.

It should not own:

- product business logic;
- application services;
- HTTP route implementations;
- browser UI automation;
- provider credentials;
- production data access;
- long-running workflow execution.

Concrete journeys should live near the application surface they prove. Reusable
helpers belong in `packages/journeys`; app-level journeys can live under
`apps/api/src/journeys` or `apps/api/src/e2e`; product-package journeys can live
under `packages/<product>/src/journeys` when they exercise service-level
behavior without HTTP.

## Naming

Use `journey` for business-flow tests:

```text
sec1-questionnaire-response.journey.test.ts
sec1-evidence-refresh.journey.test.ts
sec1-export-packet.journey.test.ts
```

Use stable journey ids:

```text
sec1.respond-to-questionnaire
sec1.refresh-evidence-library
sec1.export-response-packet
```

Journey ids should be referenced by future action manifests so the repository
can prove every important product action participates in at least one real flow.

## Definition Shape

A journey definition should be explicit and boring:

```ts
export const respondToQuestionnaireJourney = defineJourney({
  id: "sec1.respond-to-questionnaire",
  title: "Respond to a security questionnaire with cited evidence",
  owner: "@repo/sec1",
  mode: "api",
  requires: {
    database: true,
    ai: "fake",
    storage: "local_fake",
  },
  actions: [
    "workspaces.workspace.create",
    "documents.document.create",
    "sec1.evidence.upload",
    "sec1.questionnaire.import",
    "sec1.answer.generate",
    "sec1.answer.approve",
    "sec1.response.export",
  ],
  run: async (ctx) => {
    // arrange product state
    // invoke API/CLI/SDK/harness operations
    // return created ids and artifact references
  },
  verify: async (ctx, result) => {
    // assert durable state, audit events, and exported artifacts
  },
})
```

The package should not require this exact API forever, but every journey needs
the same information: id, owner, execution mode, dependencies, action coverage,
run steps, and verification.

## Execution Modes

Product Journeys should support more than one mode over time:

- `service`: runs package services directly with injected repositories.
- `api-in-process`: runs the Hono app in process for fast API verification.
- `api-live`: calls a locally running API service through the harness URL.
- `cli`: drives the app through the CLI as an operator or agent would.
- `sdk`: drives the app through the generated API client.

The default should be `api-in-process` for speed and determinism. `api-live` and
`cli` are useful for handoff smoke tests because they prove more of the local
runtime stack.

## Harness Contract

Journeys must use harness-derived resources:

- isolated local database;
- local API URL when using live mode;
- local fake storage or sandbox provider storage;
- fake or sandbox AI providers by default;
- deterministic test actors, organizations, API keys, and workspaces.

Journeys must not require:

- production credentials;
- browser automation;
- manual setup;
- hidden shared state;
- real customer data.

If a journey cannot run locally from a fresh checkout after the standard setup
commands, the harness contract is incomplete.

## Relationship To Actions

Actions define what the product can do. Product Journeys prove those actions
work together.

Use the repository-wide vocabulary from `docs/harness/actions.md`:

```text
Action = product capability
Tool = AI/agent-callable adapter for a capability
Journey = executable proof that capabilities work together
```

The future `packages/actions` checker should be able to fail when:

- a public action is not referenced by any journey;
- a mutation action has no audit assertion in a journey;
- an action claims harness exposure but no journey can invoke it through the
  harness;
- an agent-callable action has no journey proving the delegated execution path.

Actions are the capability map. Journeys are the executable proof.
`docs/harness/tool-action-journey-closure.md` defines the full closure loop for
capabilities that also have tool, agent, audit, storage, or workflow surfaces.
Use that guide before making journey coverage required in `pnpm actions:check`.

## Relationship To Chat And Agents

Chat and agent packages should use Product Journeys early.

A kernel journey should prove:

```text
create organization
create workspace
create chat
post user message
start agent run
agent invokes fake action
record action result
post assistant summary
verify transcript, agent steps, AI generation, audit, and artifacts
```

This proves the agentic loop without a UI and without real external services.

## Reporting

A journey run should produce a small structured report:

```json
{
  "journeyId": "sec1.respond-to-questionnaire",
  "status": "passed",
  "startedAt": "2026-05-21T00:00:00.000Z",
  "durationMs": 1240,
  "createdResources": [
    { "type": "organization", "id": "org_123" },
    { "type": "workspace", "id": "workspace_123" }
  ],
  "artifacts": [
    { "type": "export", "storageObjectId": "obj_123" }
  ]
}
```

Reports help agents debug failures without scraping terminal output. They should
avoid secrets, raw documents, raw prompts, or customer data.

## Implementation Phases

1. Add this document and agree on naming.
2. Create `packages/journeys` with `defineJourney`, shared context types, and a
   simple Vitest helper.
3. Add deterministic actor, organization, workspace, API key, and cleanup
   helpers.
4. Add audit assertion helpers.
5. Add the first app-level journey over existing workspace/document behavior.
6. Add the chat + agent kernel journey once those packages exist.
7. Connect journey ids to the future action registry.
8. Add JSON journey reports for agent debugging.

## Quality Bar

A good Product Journey is:

- product-facing;
- deterministic;
- locally runnable;
- API/CLI/SDK/harness driven;
- independent of browser automation;
- explicit about created resources;
- assertive about durable state and audit history;
- small enough to diagnose but complete enough to prove business value.

If a journey only checks that one route returns a successful response, it belongs
in route tests, not Product Journeys.
