# Template Distribution Contract

This document defines how the repository can remain a product-shaped reference
application while also supplying smaller reusable TypeScript capabilities.

The repository and registry are private pre-publication artifacts. Durable
license, versioning, release, support, provenance, and rollback decisions live
in [`distribution-governance.md`](./distribution-governance.md).

## Decision

The checked-out repository is the **full reference variant**. It intentionally
composes the product application, API, CLI, database, auth, audit, AI, chat,
documents, evidence, exports, connectors, payments, queues, workflows, provider
adapters, examples, and local harness.

The full reference variant is not the promised minimum output for every future
consumer. Smaller projects should be able to install source-owned capabilities
and curated packs without first adopting every product domain in this checkout.

The repository will use these distribution roles:

| Role | Meaning |
| --- | --- |
| `kernel` | The minimum agent-ready TypeScript project and harness contract. It must not depend on optional product capabilities. |
| `capability` | Reusable package behavior such as audit, documents, evidence, exports, or AI. A capability may be durable and may require other capabilities. |
| `provider-adapter` | Provider-specific code such as Stripe, Google Drive, Vercel Blob, or Vercel Queues integration. |
| `example` | Reference behavior or scaffolding that proves a pattern but is not silently enabled as complete product behavior. |
| `pack` | A curated composition of kernel, capability, provider-adapter, or example items. A pack owns no hidden business logic. |
| `full-reference` | The current product-specific checkout, used to prove the capabilities work together. |

Current workspace assignments live in the machine-readable
[`repository.classification.json`](../../repository.classification.json).
`pnpm invariants:report` derives dependencies and source surfaces, then compares
them with that declared intent. Package optionality must not be inferred from
folder names alone.

`pnpm invariants:check`, also run by `pnpm architecture:check`, fails on explicit
classification, declared-surface, registry-metadata, and dependency-resolution
contradictions. Dependency-direction findings remain advisory.
`pnpm invariants:check:strict` is the phase/release handoff gate and requires a
report with no findings.

## Source Ownership

Installed capabilities become customer source distributions only under an
executed source-use agreement and a recorded `managed`, `customized`, or
`ejected` ownership mode. The current local installation fixture is an internal
pre-publication proof. Its canonical `UNLICENSED` marker is not a customer
license and does not authorize external source delivery. Installation does not
transfer upstream copyright. The technical shape follows the shadcn source-copy
model: installation copies code into the consumer instead of hiding behavior
behind a separately versioned runtime dependency.

The customer delivery record enumerates the exact source, immutable upstream
release identity, immutable recipient-repository commit, modification state,
destination repository, and mode. Unlisted source, the automation control
plane, private source registry, and release infrastructure remain
factory-retained. The rights, support boundary, update path, security
responsibility, and exit consequences for each mode live in
[`distribution-governance.md`](./distribution-governance.md).

The current distribution mechanism is a shadcn-compatible source registry. It
can distribute non-UI files, npm dependencies, and composed registry
dependencies. Registry items may represent individual capabilities or curated
packs.

The registry is not the package manager and does not replace pnpm workspaces:

- workspace package manifests remain the source of package dependencies;
- external npm dependencies remain in the installed package's `package.json`;
- pnpm installs and links the resulting workspace after source installation;
- the registry must not inject production credentials;
- registry items must not overwrite hand-maintained root catalogs to register
  themselves;
- generated or source-derived catalogs should discover installed capability
  manifests instead.

The first source-registry slice is implemented and documented in
[`registry.md`](./registry.md). It retains GitHub source-registry addresses for
the future public shape and proves clean local installation into a disposable
fixture before broad package coverage is added. Direct remote installation is
not supported while the repository is private. Hosted registry infrastructure,
upgrade behavior, and uninstall behavior remain follow-up decisions. Installed
source and version provenance are part of the current contract.

## Capability Classification

Every current workspace exposes machine-readable classification.
Classification answers only facts that cannot be derived reliably from source:

- distribution role;
- core, optional, reference-only, or excluded installation status;
- maturity such as starter, usable, durable, or production-shaped;
- registry eligibility and registry item name;
- required or intentionally absent public surfaces;
- explicit runtime requirements or provider constraints;
- explicit exceptions with a reason.

Do not copy dependency, action, API, CLI, journey, audit, or environment lists
into classification metadata when those facts can be read from package
manifests and owning source files. The invariant report should derive them and
compare the result with the declared role.

`packages/payments` is an optional API-first capability in that classification.
Its default CLI absence is deliberate rather than missing coverage: the
classification records `cli` as intentionally absent with a reason, and the
invariant and action checks reject future command drift until a concrete
Payments operator workflow removes that opt-out.

## Honest Surfaces

The full reference variant may contain examples and starter rails, but it must
not present them as completed product capabilities.

- A declared action surface must point to a real callable surface or an
  explicit checked exception.
- A cron or workflow example must be disabled or visibly classified as an
  example until it owns real durable behavior.
- Optional provider capabilities must fail clearly when selected without their
  required configuration.
- Installing a capability must not require editing a hidden list in another
  package before checks can discover it.

This contract is why mechanical closure and placeholder removal precede broad
registry publication.

## Project Rename Contract

The harness exposes an idempotent project rename command. The first version
renames project identity, not the `@repo/*` workspace scope:

```bash
pnpm rename "Acme Platform" --dry-run
pnpm rename "Acme Platform"
```

It updates:

- the root package name;
- `harness.config.ts` project identity;
- default local service and logger identity;
- Vercel project-name fallbacks;
- Codex environment display metadata;
- tracked documentation examples that represent the current project name.

The command must emit machine-readable changed, skipped, and unresolved paths;
avoid ignored runtime state; support a check or dry-run mode; and leave the
renamed repository passing the normal workspace, typecheck, and build gates.
Package-scope renaming is a separate future decision.
The full command and JSON output contract live in
[`project-rename.md`](./project-rename.md).

## Decisions Still Deferred

The invariant report now describes the existing repository. These decisions
remain follow-up work:

- which additional durable packages become atomic registry items;
- whether connector providers remain package subpaths or become workspaces;
- the first broader product-capability packs;
- automatic uninstall or upgrade semantics;
- a second-stage durable-domain generator.

Registry eligibility is deliberately broader than publication. It identifies a
candidate workspace; it does not define a supported pack, variant, or lifecycle
promise. Atomic items and pack composition remain explicit in registry
manifests. Do not add duplicated dependency or source-surface metadata merely to
make variants visible. Add machine-readable variant metadata only when a
selected capability has two genuinely supported forms whose distinction cannot
be derived from their manifests.

## Delivery Order

Use this order so distribution does not encode current drift:

1. add package classification and the repository invariant report;
2. promote low-ambiguity invariants to mechanical checks;
3. prove registry installation with representative fixtures;
4. add the idempotent project rename command;
5. select the next capabilities and any real variants from registry-eligible
   candidates;
6. close authorization, durable-link, connector-materialization, side-effect,
   and journey requirements for those candidates;
7. add explicit registry manifests, pack dependencies, and disposable
   installation fixtures;
8. publish the broader capability and provider packs.

The current implementation has completed steps 1 through 4. The registry pilot
proves one kernel package, one durable capability, one provider adapter, and a
composed pack. The rename fixture proves normalized, idempotent identity changes
through runtime setup, workspace, typecheck, and build gates. Broader package
publication and deeper product guarantees remain follow-up work.

## Next Distribution Sequence

| Idea | Place in the plan | Completion signal |
| --- | --- | --- |
| Package and variant selection | Phase 5A candidate classification | A selected candidate has an explicit atomic item or pack role; variant metadata is added only for a non-derivable supported distinction. |
| Public authorization boundary | Phase 5A, HAR-43 and HAR-49 | Public methods are classified, access setup is consistent, and deny paths fail before side effects. |
| Durable resource links | Phase 5A/5B, HAR-54 | [`resource-links.md`](./resource-links.md) classifies the retained cross-package resource and execution links in HAR-54's scoped inventory; proven owner-validation gaps are routed to bounded implementation work with focused and journey proof. |
| Connector cleanup and materialization | Phase 5A, HAR-45 and HAR-55 | Fetch, materialize, reconcile, and cleanup ownership is explicit before a connector pack is stable. |
| Durable side effects | Phase 5A, HAR-32 then HAR-53 | Outbox ownership is classified and the action-to-side-effect matrix is mechanically inspectable. |
| Minimum-permission journeys | Phase 5B, HAR-42 then HAR-48 | Required mature actions have allow/deny journey coverage at the least privilege they promise. |
| CLI and generator propagation | Phase 5C, HAR-47 and HAR-46 | Coverage is source-derived and newly generated rails cannot omit the enforced contract. |
| Broader atomic items and packs | Phase 5D | Each item has dependency closure, clean-target installation, normal workspace checks, and focused behavior tests in a disposable consumer. |
| Hosted registry, receipts, upgrades, and uninstall | Later registry lifecycle phase | Version, conflict, ownership, rollback, and removal contracts are defined and tested. |
| Connector workspace split or `@repo/*` scope rename | Separate design phases | The compatibility and migration boundary is decided before expanding the public contract. |

## Verification Expectations

The distribution contract itself is documentation-only. Implementation slices
must add focused tests and use the relevant subset of:

```bash
pnpm docs:check
pnpm generators:check
pnpm workspace:check
pnpm architecture:check
pnpm actions:check
pnpm typecheck
pnpm build
pnpm test:unit
```
