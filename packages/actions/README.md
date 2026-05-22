# @repo/actions

Declarative product capability manifests for the harness template.

This package is the future enforcement layer between product behavior and the
surfaces that expose it. It should make product capabilities visible before
they become hidden API routes, CLI commands, tools, workflows, or journeys.

## Package Status

`durable-primitive` (Durable Primitive)

The first slices are intentionally small. The package currently owns the
workspace shell, typed errors, and core vocabulary that future action definition
and registry code will use. It does not execute product behavior yet.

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
- `ActionVisibility`: `public` or `internal`
- `ActionPermissionRequirement`
- `ActionAuditExpectation`
- `ActionJourneyRequirement`
- `ActionToolLink`

The next real behavior should add coverage checks on top of this vocabulary and
definition registry.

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
  surfaces: ["api", "workflow", "harness"],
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
- mutations must declare permission expectations;
- mutations must declare audit expectations or explicitly opt out with a
  non-empty `auditOptOutReason`;
- actions with the `tool` surface must declare a matching `tool` reference with
  both a tool id and AI SDK-safe tool name.

Do not add a repository or database schema until action manifests need durable
storage. The initial registry should be source-code declarations plus a checker.

## Checker

Run:

```sh
pnpm actions:check
```

The checker validates the source-declared action manifest shape only. It does
not yet prove that declared API routes, CLI commands, SDK methods, harness
commands, tools, workflows, or cron jobs exist.

Package-owned declarations should live in `packages/<owner>/src/actions.ts`.
The repo-level `actions.manifest.ts` file aggregates those package manifests for
`pnpm actions:check`.

## Completion Bar

`@repo/actions` is useful when:

- real existing capabilities are declared as actions;
- duplicate and malformed action declarations fail tests;
- mutation actions must declare permissions and audit expectations or an
  explicit exemption reason;
- the product-domain generator emits action rails;
- `pnpm actions:check` can run in `pnpm verify`.
