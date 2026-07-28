# Actions

`packages/actions` owns source-declared product capability manifests.

The action manifest is a map of meaningful product behavior. It is not an
executor, service layer, workflow runner, tool runtime, API router, CLI surface,
or journey runner.

## Mental Model

```text
Action = product capability
Tool = AI/agent-callable adapter for a capability
Journey = executable proof that capabilities work together
```

An action answers: "what can the product do?"

Examples:

- `workspaces.create`
- `documents.version.parse`
- `evidence.claim.support_status.update`
- `agents.run.start`
- `chats.message.post`

Actions should be stable, boring, and product-facing. They describe capability
identity, ownership, visibility, invocation surfaces, permission expectations,
audit expectations, journey expectations, and optional tool linkage.

Read `docs/harness/tool-action-journey-closure.md` for the end-to-end process
that closes an action through API/service behavior, optional tool exposure,
agent invocation, durable state, audit events, and journey proof.

## Auth, Actions, And Access

Keep these boundaries separate:

- `packages/auth` verifies identity and credentials. It owns sessions, API
  keys, Better Auth integration, and normalized API actor context.
- `packages/actions` declares product capability metadata. It names the action,
  owner, visibility, surfaces, required permissions, audit expectations, and
  journey expectations.
- `packages/access` evaluates whether a normalized access actor can perform an
  action on a resource in an organization or workspace. It returns allow/deny
  decisions and typed access failures.

Action manifests do not authorize requests by themselves. The
`requiredPermissions` field is metadata that `@repo/access` and checker tooling
can read; it is not a substitute for a service-layer access check.

Exported service methods that are not standalone product actions must still be
classified explicitly. Use the `ServiceMethodAccessClassifications` vocabulary
from `@repo/access` to keep an exhaustive package-owned map:

- product operations are `public-action` entries tied to their stable action
  ids and runtime enforcement mechanism;
- provider, workflow, callback, and diagnostic helpers are `internal-port`
  entries with named caller constraints;
- raw owner-scoped reads used to validate or compose another action are
  `resource-reader` entries with the enclosing authorization requirement; and
- helpers exported only for tests are `test-only` entries.

Classification does not grant access and does not replace an action manifest.
It makes the absence of a standalone action deliberate and reviewable while the
service or its authorized caller continues to enforce the recorded boundary.

Within `ServiceMethodAccessClassifications<Service, ActionId>`,
`required-authorization` is intentionally narrower than the standalone
classification vocabulary. Classified service members must use
single-signature property functions or explicit unions of them. Each property
function must have a first required parameter that structurally requires
`readonly authorization: unknown`, and every explicit union branch must satisfy
that shape. Multi-signature callable types are unsupported, including
overloaded method declarations, overloaded callable properties, and function
intersections, because TypeScript conditional inference exposes only their
final call signature. Model those callable paths as separate properties or an
explicit union of single-signature property functions instead. Optional,
missing, or later-argument authorization and uninspectable or zero-argument
methods fail the compile-time mapping inside this supported boundary. This
proves only that the required field exists; it does not validate the value or
replace runtime authorization. Other classifications remain independent of
method input shape.

API middleware remains useful as a transport gate. For example, a route can
require an API key with coarse `organization:write` permission before it parses
or routes a request. That gate is not enough for product authorization because
the same capability may be reached through tools, workflows, agents, CLI, SDK,
cron, tests, or direct package service calls. Sensitive product services must
call `@repo/access` before durable reads, mutation writes, audit writes, storage
uploads, provider calls, workflow starts, or queue publishes.

Use the action's stable id and declared permissions as the service access
contract. The access actor must come from the caller's real authorization
context: session user, API key, agent run snapshot, workflow actor, or system
actor. Do not reuse `AuditActor` as an access actor; audit identity is
deliberately too small for authorization.

## Actions

An action is a product capability.

Actions are declared in the package that owns the behavior. For packages, use a
package-local `src/actions.ts` file and add that package's manifest to the root
`actions.manifest.ts` file.

`pnpm gen product-domain` creates this file for generated product domains and
wires it into the root manifest. Hand-authored domains should follow the same
shape.

Actions should declare:

- stable dotted id;
- owner package or app id;
- kind: `query`, `mutation`, `workflow`, or `system`;
- public or internal visibility;
- invocation surfaces such as API, CLI, SDK, harness, tool, workflow, or cron;
- required permissions for sensitive reads and mutations;
- trusted actor metadata for workflow/system-only execution paths when the
  service intentionally allows those actors without user, API key, or agent
  permission checks;
- expected audit events for mutations, or an explicit opt-out reason;
- journey requirements proving the capability works;
- tool id/name when the action is exposed to AI or agents as a tool.

Actions should not:

- execute product behavior;
- import repositories or service factories;
- record audit events;
- call provider SDKs;
- know API route implementation details beyond declared surface metadata;
- replace product package services.

Invocation surfaces may use the legacy shorthand:

```ts
surfaces: ["api"]
```

Prefer structured surface references for new capabilities because they give the
checker concrete handles to validate later. Existing kernel package manifests
should already use this structured shape; the shorthand is only a compatibility
bridge for early incubating packages:

```ts
surfaces: [
  { operationId: "createDocument", type: "api" },
  { command: "documents create", type: "cli" },
  { method: "documents.create", type: "sdk" },
]
```

Journeys are not invocation surfaces. Keep executable proof in
`journeyRequirements`:

```ts
journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }]
```

## Trusted Actors

Trusted actor metadata is a narrow authorization bridge between source-declared
actions and `@repo/access`.

Use `trustedActorTypes` only for capabilities that are intentionally performed
by first-party workflow or system actors, such as an internal workflow resume
step or a scheduled maintenance action. The only valid values are `workflow` and
`system`. Users, API keys, and agents must continue through normal permission
or delegated-permission checks and cannot be marked as trusted actor types.

Declaring a trusted actor type does not execute the action and does not replace
service-layer authorization. Product services still call `@repo/access` with the
real actor context and action id before sensitive behavior.

## Tools

A tool is an AI/agent-callable adapter for a product capability.

Tools live with the package that owns the product behavior, usually under
`packages/<owner>/src/tools/`. They import `@repo/tools`, define AI SDK-aligned
schemas and names, and call the owning package's service.

The action remains the product capability. The tool is one possible invocation
surface for that capability.

For example:

```text
documents.version.parse = action
parseDocumentVersion = tool adapter for an agent or assistant
```

Tool-linked actions must declare a `tool` surface and a tool reference in the
action manifest. This keeps agent-callable behavior visible to coverage checks
without making `packages/actions` execute tools directly.

Tool execution contexts that call protected product services must carry a
verified authorization handoff. For agent-backed tools, `packages/agents`
derives that handoff from the persisted run permission snapshot and passes it as
`ToolExecutionContext.authorization`. Product tools must pass that authorization
through to their owning service and must not treat descriptor
`requiredPermissions` as runtime grants.

New tool-linked actions may put the tool metadata directly on the structured
surface:

```ts
surfaces: [{ id: "documents.version.parse", toolName: "parseDocumentVersion", type: "tool" }]
```

Generated product domains include tool-surface checklist comments in
`src/actions.ts`, but they do not create tools by default. Add tools only when
the capability should be callable by an agent or assistant:

```sh
pnpm gen tool --args packageName=documents,toolId=documents.version.parse
```

After generating a tool:

- keep it under `packages/<owner>/src/tools/`;
- make it call the owning package service, not API routes or app runtime code;
- add the structured `tool` surface and `tool` metadata to the owning action;
- add the concrete descriptor to the action coverage catalog once stable;
- add an agent/tool journey proving durable state, audit, and ledger behavior.

## Journeys

A journey is executable proof.

Journeys live in `packages/journeys` when they cross package boundaries or need
the running API. They prove that actions work together through real harness
paths, not only through isolated unit tests.

Journeys should prove the business flow and durable side effects:

- API or harness invocation;
- service behavior;
- durable records;
- audit events;
- relevant agent/chat/tool/evidence/document side effects;
- cleanup and deterministic local resources.

Journeys should not become a replacement for unit tests, repository integration
tests, or API route tests. They prove the end-to-end product path.

## Relationship

Use this hierarchy:

```text
Action manifest
  declares product capability and expected surfaces

Tool
  adapts one action for AI or agent invocation

Journey
  proves one or more actions work through the application boundary
```

This gives the repository three separate checks:

- the manifest says the capability exists;
- the tool makes selected capabilities callable by agents;
- the journey proves the capability works in context.

For tool-linked capabilities, the closure standard is stricter than "the tool
exists." The action must declare the concrete tool id/name, the owning package
must expose a descriptor under `src/tools/`, the agent path must record tool
invocation in the ledger, and a journey must prove product state plus audit
state after execution.

## Current Checker

Run:

```sh
pnpm actions:check
```

The checker validates manifest shape and selected structured references. The
application CLI catalog is derived from the Commander registry and checked in
both directions for product-owned command namespaces. SDK, harness, workflow,
cron, tool, and journey coverage remains opt-in until each surface has a stable
source of truth. API coverage is stricter for trusted package owners listed in
the repository coverage catalog.

`@repo/actions` has an opt-in coverage-catalog API for the next layer of
enforcement. Programmatic callers can pass known API operation ids, CLI
commands, SDK methods, harness commands, concrete tool id/name pairs, workflow
ids, cron job ids, and journey ids to `checkActionManifestEffect`. Structured
references are checked when the corresponding catalog field exists. Legacy
shorthand surfaces and omitted catalog fields are counted as unchecked so
migration can happen package by package.

Catalogs can also mark selected API operations, CLI commands, and journey ids as
required for a package owner. That reverse check protects package-by-package
adoption: if a public document route appears in OpenAPI with the `Documents`
tag, or a stable product CLI command appears in the required CLI catalog, root
`pnpm actions:check` fails until an action owned by that package declares the
matching structured API surface, CLI surface, or journey requirement. Add reverse
checks only for domains whose manifests are ready to be treated as complete.

Root `pnpm actions:check` now wires the catalogs that have stable source-of-truth
data:

- API operation ids from the generated OpenAPI snapshot;
- required API operation ids for these OpenAPI tags and owners:
  `Dashboard` -> `@repo/api`, `Agents` -> `@repo/agents`,
  `Chats` -> `@repo/chat`,
  `Connectors` -> `@repo/connectors`, `Documents` -> `@repo/documents`,
  `Evidence` -> `@repo/evidence`, `Exports` -> `@repo/exports`,
  `Payments` -> `@repo/payments`, and `Workspaces` -> `@repo/workspaces`;
- product CLI command ids derived from the registered leaf commands under the
  agents, chats, connectors, documents, evidence, exports, and workspaces
  namespaces;
- journey ids for package-level durable flows;
- required product CLI command coverage for agents, chats, connectors,
  documents, evidence, exports, and workspaces;
- classification-backed intentional CLI absence for Payments, including the
  checked owner and rationale;
- required journey coverage for dashboard, connectors, documents, and exports;
- agent AI SDK `WorkflowAgent` surface ids from `@repo/agents`;
- concrete tool descriptors for stable product-owned tools such as
  `exports.create_markdown`.

Cron, SDK, and harness catalogs should be added only when those surfaces have
equally stable manifests. Tool catalogs should be derived from concrete
product-owned tool descriptors, not parallel string lists. Until then, their
structured references show up as unchecked coverage rather than false precision.
When concrete tools are provided, catalog normalization also exposes their
stable tool ids and AI SDK tool names for compatibility with older checker
callers.

The CLI reverse check walks the real `createProgram()` Commander graph, so
nested commands such as `connectors artifacts materialize` are collected
without a parallel string list. `apps/cli/src/command-catalog.ts` classifies
every registered leaf command. Unknown namespaces fail the checker until they
receive a deliberate classification.

The catalog intentionally excludes operator and credential commands that are
not product-owned action surfaces:

- `health`, `ready`, `identity`, and `doctor` are system diagnostics.
- `api-keys *` commands stay local to auth/server credential management until a
  properly authenticated product route owns that behavior.
- `examples materialize-artifact-workflow` and
  `examples cleanup-artifact-workflow` are local operator tooling that consume
  examples; they are not product capabilities.
- `pnpm harness ...` is the separate harness command surface and is not part of
  the application Commander registry.

An optional capability may deliberately have no product CLI surface. Record
that non-derivable intent with `cli` in the workspace's
`intentionallyAbsentSurfaces` plus an `allow-cli-absence` exception and reason
in `repository.classification.json`. The root action catalog derives the package
owner from that workspace, prints the reason, and fails if the owner later
acquires a registered CLI command or public action CLI surface without removing
the opt-out. Payments is the first checked intentional absence.

To add another package to reverse-required API coverage:

1. Make the package action manifest complete for its public OpenAPI tag.
2. Use structured API surfaces on every public action:
   `{ operationId: "...", type: "api" }`.
3. Confirm internal or experimental routes are not part of the trusted public
   tag, or move them behind an internal tag before enforcement.
4. Add the tag/owner pair to `repositoryRequiredApiCoverageTags` in
   `scripts/actions/coverage-catalog.ts`.
5. Run `pnpm actions:check`; the failure should name the missing owner and
   operation id if coverage is incomplete.
6. Update this doc when the owner becomes part of the stable checker contract.

To add reverse-required CLI or journey coverage:

1. Confirm the CLI command or journey id is a stable product surface, not a
   diagnostic, credential, local materializer, or other operator-only command.
2. Register product commands under a classified product namespace in
   `createProgram()`. A new namespace must be mapped to its package owner in
   `apps/cli/src/command-catalog.ts`; existing product namespaces are collected
   automatically.
3. Add a structured `{ command: "...", type: "cli" }` surface or
   `journeyRequirements` entry to the owning public action. Journey ids still
   use the explicit owner groups in `scripts/actions/coverage-catalog.ts`.
4. Run `pnpm actions:check`; the failure should name a registered product
   command missing from its owner's actions or an action CLI surface missing
   from the registry.

The desired sequence for each surface type is:

1. define structured surface references;
2. add partial coverage catalogs;
3. migrate package manifests from shorthand to structured references;
4. make selected catalog checks required once the backing route, CLI, SDK, tool,
   workflow, cron, or journey catalog is stable.

The expected future direction is coverage enforcement:

- public mutations have permission and audit expectations;
- public actions are referenced by journeys;
- tool-linked actions have generated or hand-authored tools;
- harness-exposed actions have at least one harness/API journey;
- API/CLI/SDK surfaces cannot drift silently from the manifest.

## Audit Proof Report

Run the source-derived audit proof inventory with:

```sh
pnpm actions:audit:report -- --pretty
```

Every action audit expectation appears in the JSON report. Owning manifests may
attach repository-relative service, audit-recorder, and test paths directly to
an expectation. The report validates those paths against tracked repository
source and assigns one status:

- `rollback-proven`: at least one declared integration test proves required
  audit failure rolls back the matching lifecycle write;
- `unit-only`: unit coverage observes or fails the audit behavior, but no
  rollback integration proof is declared;
- `missing-proof`: the expectation has no declared test proof, including when
  its service and recorder paths are known;
- `exception`: a source-owned reason explains why the expectation is delegated
  or cannot use the ordinary proof shape.

Connectors, Exports, and Payments are the initial deliberately uneven fixtures.
They demonstrate all four states without pretending that a file name proves the
quality of its assertions.

This inventory is advisory. `missing-proof` entries do not fail
`actions:check`, `ci:pr`, or exact-head signoff. Invalid manifest metadata,
contradictory exception/test declarations, and stale evidence paths do fail
report generation because publishing false source evidence is mechanical drift,
not an audit-quality judgment. Promote a proof class into a hard repository gate
only after the relevant owner set, evidence semantics, and noise threshold are
stable.

Keep proof metadata declarative. It may point to product services, package audit
recorders, and focused tests, but it must not make `@repo/actions` import or
execute those implementations. Subjective review of authorization, transaction
scope, event content, and test quality remains outside this report.

## Documents And Storage

Document upload-native behavior is intentionally represented as document
actions, not storage actions. `packages/storage` reserves metadata, writes
bytes, reads text, and manages provider lifecycle. `packages/documents` owns the
product capabilities users and agents invoke: create a document, create or
finalize upload-backed text versions, create connector-backed storage versions,
parse storage-backed text, and list chunks.

`documents.version.upload.text.reserve` remains a product action because it is a
public mutation that reserves storage metadata for a document version workflow.
It explicitly opts out of audit because the product-visible lifecycle event is
`document.version.created`, emitted only once bytes are available and a durable
document version exists.
Connector materialization invokes the document-version create action through
`@repo/documents` after a fetched artifact has been written to
organization-owned storage; the connector API route is the public operation
that exposes that import workflow.
