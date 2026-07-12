# Template Distribution Contract

This document defines how the repository can remain a product-shaped reference
application while also supplying smaller reusable TypeScript capabilities.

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

Installed capabilities are source distributions. The receiving repository owns
the installed files and may modify them. This is the same ownership model used
by shadcn registries: installation copies code into the consumer instead of
hiding behavior behind a separately versioned runtime dependency.

The initial distribution mechanism should be a shadcn-compatible source
registry because it can distribute non-UI files, npm dependencies, and composed
registry dependencies. Registry items may represent individual capabilities or
curated packs.

The registry is not the package manager and does not replace pnpm workspaces:

- workspace package manifests remain the source of package dependencies;
- external npm dependencies remain in the installed package's `package.json`;
- pnpm installs and links the resulting workspace after source installation;
- the registry must not inject production credentials;
- registry items must not overwrite hand-maintained root catalogs to register
  themselves;
- generated or source-derived catalogs should discover installed capability
  manifests instead.

Public registry hosting, upgrade behavior, uninstall behavior, and installation
receipts are follow-up implementation decisions. The first registry slice must
prove clean installation into a disposable fixture before broad package
coverage is added.

## Capability Classification

Every installable workspace will eventually expose machine-readable
classification. Classification must answer only facts that cannot be derived
reliably from source:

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

The harness will add an idempotent project rename command. The first version
renames project identity, not the `@repo/*` workspace scope.

It should update:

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

## Decisions Still Deferred

The invariant report now describes the existing repository. These decisions
remain follow-up work:

- which durable packages become atomic registry items;
- whether connector providers remain package subpaths or become workspaces;
- the first supported capability packs;
- automatic uninstall or upgrade semantics;
- a second-stage durable-domain generator.

## Delivery Order

Use this order so distribution does not encode current drift:

1. add package classification and the repository invariant report;
2. promote low-ambiguity invariants to mechanical checks;
3. prove registry installation with representative fixtures;
4. add the idempotent project rename command;
5. publish broader capability and provider packs;
6. deepen authorization, durable-link, and side-effect guarantees before
   treating affected packages as stable installable capabilities.

The current implementation has completed steps 1 and 2. Registry eligibility
now has selected mechanical consistency enforcement; publication readiness
remains provisional until the HAR-58 installation fixture is complete. The
strict invariant gate is clean before that work begins.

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
