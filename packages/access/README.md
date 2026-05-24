# @repo/access

Shared authorization decision layer for product capabilities.

Package status: `incubator`.

This package is the home for answers to:

```txt
Can this actor perform this action on this resource in this organization/workspace?
```

## Boundaries

- `packages/auth` owns identity, sessions, API keys, memberships, and Better
  Auth integration.
- `packages/actions` owns declarative product capability manifests and required
  permission metadata.
- `packages/access` owns policy vocabulary, access decisions, denial reasons,
  and Effect-native authorization helpers.
- Product packages call access before sensitive reads or mutations.

Access checks belong in product services, not only API route adapters. API,
tools, agents, workflows, CLI, SDK, and direct service callers need the same
decision.

## Implemented Slices

HAR-10 creates the package shell and core vocabulary only:

- actors;
- resources;
- permission requirements;
- authorization request normalization;
- allow/deny decision types;
- stable denial reason codes;
- typed `AccessDeniedError`.

Reader ports, action manifest integration, actor-specific policies, service
enforcement, and journey coverage are follow-up slices.

HAR-11 adds read-only reader ports for authorization facts that access needs
but does not own:

- memberships;
- workspaces;
- API key scopes;
- agent permission snapshots;
- resource ownership;
- action metadata.

Use `createAccessReadersLayer(...)` to inject concrete readers into Effect
services. Use `@repo/access/testing` for in-memory readers and builders in unit
tests. These readers deliberately expose only `find`, `get`, and other read
operations. Database readers should be added only after the policy evaluator
shape is proven.

## Vocabulary Rules

Keep the vocabulary small and explicit. Do not introduce a broad policy DSL
until repeated product policy needs prove that a small typed evaluator is not
enough.

Actor types currently modeled by access:

- `user`;
- `api_key`;
- `agent`;
- `workflow`;
- `system`.

Denial reason codes must be safe to expose through API/tool/service mapping.
They should explain the category of denial without leaking secrets or raw
provider details.

## Verification

Use targeted checks while working in this package:

```sh
pnpm --filter @repo/access test:unit
pnpm --filter @repo/access typecheck
pnpm --filter @repo/access build
```

Run `pnpm workspace:check` after package shell changes and `pnpm docs:check`
when the root README shape map changes.
