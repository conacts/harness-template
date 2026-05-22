# @repo/actions

Declarative product capability manifests for the harness template.

This package is the future enforcement layer between product behavior and the
surfaces that expose it. It should make product capabilities visible before
they become hidden API routes, CLI commands, tools, workflows, or journeys.

## Package Status

`durable-primitive` (Durable Primitive)

The first slice is intentionally small. The package currently owns the workspace
shell and typed errors that future action definition and registry code will use.
It does not execute product behavior yet.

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

## First Slice

The first real behavior should define the core action manifest vocabulary and
registry validation:

- stable dotted action ids;
- owner package/app id;
- action kind;
- declared invocation surfaces;
- permission expectations;
- audit expectations;
- journey coverage expectations;
- optional tool linkage.

Do not add a repository or database schema until action manifests need durable
storage. The initial registry should be source-code declarations plus a checker.

## Completion Bar

`@repo/actions` is useful when:

- real existing capabilities are declared as actions;
- duplicate and malformed action declarations fail tests;
- mutation actions must declare permissions and audit expectations or an
  explicit exemption reason;
- the product-domain generator emits action rails;
- `pnpm actions:check` can run in `pnpm verify`.
