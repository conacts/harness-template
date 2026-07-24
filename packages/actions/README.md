# @repo/actions

Declarative product capability manifests for the harness template.

This package is the enforcement layer between product behavior and the surfaces
that expose it. It makes product capabilities visible before they become hidden
API routes, CLI commands, tools, workflows, or journeys.

## Package Status

`durable-primitive` (Durable Primitive)

The package owns source-declared action definitions, registry validation, and
coverage checks. It does not execute product behavior.

## Scope

This package should own:

- action definition contracts;
- action registry validation;
- action coverage checks;
- typed action definition and registry errors;
- helper contracts that connect actions to API, CLI, SDK, harness, tool,
  workflow, cron, audit, permission, and journey surfaces.

This package should not own:

- product service execution;
- HTTP routes;
- CLI command implementations;
- AI SDK tool execution;
- audit event persistence;
- journey execution.

Use this mental model:

```text
Action = product capability
Tool = AI/agent-callable adapter for a capability
Journey = executable proof that capabilities work together
```

See `docs/harness/actions.md` for the durable explanation of how actions,
tools, and journeys fit together.

## Vocabulary

The core vocabulary is available from `@repo/actions`:

- `ActionId`
- `ActionOwner`
- `ActionKind`: `query`, `mutation`, `workflow`, or `system`
- `ActionSurface`: `api`, `cli`, `sdk`, `harness`, `tool`, `workflow`, or
  `cron`
- `ActionSurfaceReference`: either a shorthand `ActionSurface` string or a
  structured surface reference with the data future coverage checks need
- `ActionVisibility`: `public` or `internal`
- `ActionPermissionRequirement`
- `ActionAuditExpectation`
- `ActionAuditProof` and `ActionAuditProofTest`
- `ActionJourneyRequirement`
- `ActionToolLink`
- `ActionTrustedActorType`

The registry and checker also expose optional coverage-catalog contracts for
structured surface references. The catalog layer is intentionally opt-in while
existing manifests still use shorthand surfaces.

## Definition Registry

Declare capabilities with `defineAction` and assemble them with
`defineActionRegistry`:

```ts
import { defineAction, defineActionRegistry } from "@repo/actions"

export const parseTextDocumentAction = defineAction({
  auditExpectations: [
    {
      action: "document.parse.completed",
      outcomes: ["success"],
      resourceType: "document_parse_run",
    },
  ],
  id: "documents.version.parse_text",
  journeyRequirements: [{ journeyId: "documents.parse-text", mode: "api-in-process" }],
  kind: "mutation",
  owner: "@repo/documents",
  requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
  surfaces: [
    { operationId: "parseTextDocumentVersion", type: "api" },
    { type: "workflow", workflowId: "documents.parse-text" },
    { command: "documents parse-text", type: "harness" },
  ],
  visibility: "public",
})

export const actionsRegistryEffect = defineActionRegistry({
  actions: [parseTextDocumentAction],
})
```

The registry validates source-declared manifests and returns typed Effect
failures for malformed or missing actions. It does not execute product behavior.

Current validation rules:

- action ids must be stable lowercase dotted ids;
- owners must be workspace package/app ids, such as `@repo/documents` or
  `apps/api`;
- public actions must declare at least one invocation surface;
- invocation surfaces may use the legacy string shorthand or structured
  references such as `{ type: "api", operationId: "createDocument" }`;
- duplicate invocation surface types are rejected even when mixed between
  shorthand and structured references;
- mutations must declare permission expectations;
- mutations must declare audit expectations or explicitly opt out with a
  non-empty `auditOptOutReason`;
- actions with the `tool` surface must declare both a tool id and AI SDK-safe
  tool name, either through a structured tool surface or a matching `tool`
  reference.
- trusted actor metadata is limited to `workflow` and `system` for capabilities
  intentionally allowed through first-party workflow or system actors. Users,
  API keys, and agents must use normal permission checks instead.

Do not add a repository or database schema until action manifests need durable
storage. The initial registry should be source-code declarations plus a checker.

## Audit Proof Inventory

An audit expectation may declare repository-relative service, recorder, and test
paths through its optional `proof` field. Run the root
`pnpm actions:audit:report -- --pretty` command to list every expectation and
classify it as `rollback-proven`, `unit-only`, `missing-proof`, or `exception`.

The report is advisory for proof gaps. Missing proof does not fail the action
checker or PR signoff. Registry-invalid metadata and evidence paths that no
longer exist fail report generation because they would make the inventory
factually stale. Keep the metadata declarative; product services and audit
recording continue to belong to their owning packages.

## Checker

Run:

```sh
pnpm actions:check
```

The root checker validates the source-declared action manifest shape and checks
the structured surface references that have stable repo catalogs today.

Current root coverage catalogs:

- API operation ids from `packages/api-client/src/openapi.json`;
- required public API operation ids for the stable package owners:
  `@repo/agents`, `@repo/ai`, `@repo/chat`, `@repo/connectors`,
  `@repo/documents`, `@repo/evidence`, `@repo/exports`, `@repo/payments`, and
  `@repo/workspaces`;
- required product CLI command ids for agents, chats, connectors, documents,
  evidence, exports, and workspaces;
- journey ids for durable package journeys;
- required journey ids for connectors, documents, and exports;
- agent AI SDK `WorkflowAgent` surface ids from `@repo/agents`;
- concrete tool descriptors for stable product-owned tools such as
  `exports.create_markdown`.

Cron, SDK, and harness catalogs are still opt-in until those surfaces have
stable source-of-truth manifests. Tool catalogs should be derived from concrete
tool descriptors, so tool action surfaces are checked as exact id/name pairs.
Normalization also exposes descriptor-derived `toolIds` and `toolNames` for
callers that still consume the legacy separate catalogs.

Programmatic callers can pass a partial coverage catalog to
`checkActionManifestEffect`:

```ts
yield* checkActionManifestEffect({
  actions,
  coverageCatalog: {
    apiOperationIds: ["parseTextDocumentVersion"],
    journeyIds: ["documents.parse-text"],
    tools: [{ id: "exports.create_markdown", toolName: "exports_create_markdown" }],
  },
})
```

When a catalog field is provided, matching structured references must exist in
that catalog. Omitted catalog fields and legacy shorthand surfaces are reported
as unchecked instead of failing. This lets us migrate package manifests in small
steps before wiring full route, CLI, SDK, tool, workflow, and journey catalogs.

Reverse-required API, CLI, and journey coverage is opt-in by owner. Add a
package only after its action manifest is complete for that catalog, then
register the owner group in `scripts/actions/coverage-catalog.ts` and run
`pnpm actions:check`.

Package-owned declarations should live in `packages/<owner>/src/actions.ts`.
The repo-level `actions.manifest.ts` file aggregates those package manifests for
`pnpm actions:check`.

Existing kernel package manifests should use structured surface references. The
legacy shorthand exists for compatibility and for very early incubating packages
only.

## Completion Bar

`@repo/actions` is useful when:

- real existing capabilities are declared as actions;
- duplicate and malformed action declarations fail tests;
- mutation actions must declare permissions and audit expectations or an
  explicit exemption reason;
- the product-domain generator emits package-local action rails and root checker
  wiring;
- `pnpm actions:check` can run in `pnpm verify`.
