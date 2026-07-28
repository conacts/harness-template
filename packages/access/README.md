# @repo/access

Shared authorization decision layer for product capabilities.

Package status: `durable-primitive`.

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

HAR-10 created the package shell and core vocabulary:

- actors;
- resources;
- permission requirements;
- authorization request normalization;
- allow/deny decision types;
- stable denial reason codes;
- typed `AccessDeniedError`.

Action manifest integration, service enforcement inside product packages, and
journey coverage are follow-up slices.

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

HAR-12 adds the first access decision helpers:

- `authorizeEffect(...)` returns an explicit allow or deny decision;
- `requireAuthorizedEffect(...)` returns the allowed decision or fails with
  `AccessDeniedError`;
- `requirePermissionEffect(...)` checks direct permissions when no action
  manifest is involved.

Authorization failures should return stable denial reason codes and safe
summaries. Reader failures and malformed inputs remain typed failures instead
of becoming deny decisions.

HAR-13 integrates `@repo/actions` through an injected registry adapter:

- use `createActionRegistryAccessReader({ registry })` to convert an
  `ActionRegistry` into the access action metadata reader;
- the adapter reads capability metadata only and never executes actions;
- do not import the root `actions.manifest.ts` file into this package.

HAR-14 adds explicit actor policy paths:

- users authorize through organization membership permission facts;
- API keys authorize through organization/config/environment binding, optional
  workspace scope, and declared key permissions;
- agents authorize through run permission snapshots, allowed action ids, and
  delegated permissions;
- workflow and system actors authorize only when action metadata explicitly
  marks their actor type as trusted;
- trusted actor metadata is intentionally limited to `workflow` and `system`,
  so users, API keys, and agents cannot bypass permission checks through a
  trusted actor flag;
- access actors stay separate from `AuditActor` because audit identity is too
  lossy for authorization decisions.

This package also owns shared reader factories for caller-provided
authorization facts:

- use `createAuthorizationAccessReaders(...)` when a package already receives a
  normalized access actor plus permission grants from an API adapter, agent,
  workflow, CLI, SDK, or test fixture;
- the factory normalizes permission grants once and creates membership, API key
  scope, and agent snapshot readers that fail closed when queried for another
  actor or organization;
- keep product resource and workspace ownership readers local to the package
  that owns those records, then pass them as `resources` or `workspaces`;
- use the default deny resource/workspace readers when the action is
  organization-scoped and no persisted resource lookup is needed.

Do not rebuild those actor-fact readers in product packages. Future DB-backed
readers should plug into the same `AccessReaders` ports through injected
repository/read ports instead of importing product repositories into
`@repo/access`.

This package also owns the source-readable service-method classification
vocabulary. Product packages use `ServiceMethodAccessClassifications` to map
every exported service method to one of four explicit boundaries:

- `public-action`, with the action ids and enforcement mechanism;
- `internal-port`, with a workflow/provider/callback/diagnostic boundary and
  named allowed callers;
- `resource-reader`, with the enclosing authorization and ownership constraint;
- `test-only`, with the test surface that may call it.

The classification is exhaustive metadata, not an authorization decision. A
`public-action` service still calls `@repo/access` or performs the declared
provider verification, while an internal or resource-reader caller remains
responsible for the recorded constraint.

The per-service `ServiceMethodAccessClassifications<Service, ActionId>` mapping
also binds `required-authorization` to the classified method signature. That
mapping supports single-signature property-function values and explicit unions
of single-signature property functions. For a union,
`required-authorization` is available only when every branch has a first
required parameter that structurally requires
`readonly authorization: unknown`. Multi-signature callable types are
unsupported, including overloaded method declarations, overloaded callable
properties, and function intersections, because TypeScript conditional
inference exposes only their final call signature. Use separate properties or
an explicit union of single-signature property functions instead. Optional or
missing authorization, authorization in a later argument, zero-argument
methods, and uninspectable `any` or `never` methods cannot claim that
classification inside the supported boundary. This is a one-way compile-time
presence check; it does not validate the authorization value or replace the
method's runtime access check. Other classifications remain available
regardless of the method input shape.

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
