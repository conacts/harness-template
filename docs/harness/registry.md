# Source Registry

This repository is a public shadcn-compatible source registry for selected
agent-ready TypeScript workspaces. Installation copies source into the consumer;
the consumer owns and may modify those files afterward.

## Commands

```bash
pnpm registry:sync
pnpm registry:validate
pnpm registry:check
```

- `registry:sync` derives each package-local manifest's complete file inventory
  from its owning `packages/*` source tree.
- `registry:validate` first rejects missing, extra, reordered, or mistargeted
  manifest files, then runs the supported shadcn source-registry validator
  across the root catalog and every included manifest.
- `registry:check` builds the registry, installs the composed pilot pack through
  the root-owned shadcn CLI into a disposable compatible pnpm workspace,
  installs normal npm dependencies, and runs workspace, architecture,
  typecheck, build, and focused unit gates.

The sync command updates only each manifest's `files` array; descriptive item
metadata stays package-local and hand-owned. Change the canonical package, run
`pnpm registry:sync`, and review the resulting inventory change. Package source
is never copied into a second registry tree.

## Catalog Shape

The root [`registry.json`](../../registry.json) composes package-local item
manifests plus the pack manifest with shadcn `include`:

| Category | Atomic item | Purpose |
| --- | --- | --- |
| Kernel | `kernel-logger` | Low-coupling structured logging workspace. |
| Capability | `capability-actions` | Durable typed action manifests, registry, and coverage primitives. |
| Provider | `provider-vercel-queues` | Vercel Queues topics, publisher, consumer, environment contract, and test helpers. |
| Pack | `pack-runtime-foundation` | Composition of the three atomic pilot items; owns no hidden source. |

Every installed file has an explicit root-relative target, making the items
universal rather than dependent on a React framework or `components.json`.
Workspace and external dependencies remain in the installed package manifests.
The registry does not act as a replacement package manager.

The root workspace owns the pinned shadcn CLI as development tooling. Registry
commands must not depend on `packages/ui` or another installable capability.

## Promotion Contract

`repository.classification.json` uses `registry.eligible` to identify
candidates. Eligibility is not publication and does not promise that an item is
safe to install independently. Promote a candidate only after:

1. its public/internal and authorization boundaries are explicit;
2. durable resource links and side effects are owned and tested;
3. connector materialization or cleanup semantics are explicit when relevant;
4. its complete workspace and npm dependency closure is represented;
5. an atomic item or composed pack manifest names the supported install shape;
6. a clean disposable consumer proves installation and focused behavior.

The registry has atomic items and composed packs, not an implicit package
variant system. A pack is the supported composition variant today. Add a
separate machine-readable variant field only after two supported forms require
different non-derivable policy; do not duplicate facts already expressed by
manifest files and `registryDependencies`.

## GitHub Installation

The root catalog is usable directly from the public GitHub repository. Pin a
tag or full commit SHA for reproducible consumption:

```bash
pnpm dlx shadcn@latest add conacts/harness-template/kernel-logger#<tag-or-sha>
pnpm dlx shadcn@latest add conacts/harness-template/capability-actions#<tag-or-sha>
pnpm dlx shadcn@latest add conacts/harness-template/provider-vercel-queues#<tag-or-sha>
pnpm dlx shadcn@latest add conacts/harness-template/pack-runtime-foundation#<tag-or-sha>
```

The pilot targets a compatible pnpm workspace that already supplies the kernel
TypeScript and Vitest configuration packages and uses the `@repo/*` scope. A
future starter pack may distribute that larger baseline; the current proof does
not imply that every arbitrary repository is a compatible target.

## Safety Boundaries

Registry items:

- install only beneath their owning `packages/*` paths;
- preserve package-local workspace and npm dependency fields;
- do not create `.env`, `.env.local`, credentials, or production values;
- do not edit root action, API, CLI, journey, or generator catalogs;
- do not silently register product behavior in the receiving application.

The disposable fixture keeps a sentinel root action catalog, rejects existing
registry target directories before installation, validates the built pack's
exact atomic dependency list before replacing it with local fixture paths, and
rejects any forbidden app, API, journey, generator, or environment path created
by installation. The clean-install proof never passes shadcn's overwrite flag.

`pnpm ci:pr` and `pnpm verify` run the fast `registry:validate` drift gate. The
network- and build-capable `registry:check` fixture stays an explicit
distribution handoff command.

## Deferred Lifecycle Behavior

Automatic upgrades, uninstall, conflict reconciliation, and installation
receipts are intentionally deferred. Until those contracts exist, consumers
should pin an item ref, review shadcn's diff before overwriting owned source,
and use normal version control to accept or revert updates.

No hosted registry service is required for the initial distribution contract.
GitHub source-registry installation is the supported first mechanism.
