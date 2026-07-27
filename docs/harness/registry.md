# Source Registry

This private repository contains a shadcn-compatible pre-publication source
registry for selected agent-ready TypeScript workspaces. Registry source uses
the canonical `UNLICENSED` private/non-open-source marker. Local installation
exists only for authorized pre-publication validation; it does not authorize
customer source delivery. A customer delivery requires an executed source-use
agreement, one recorded ownership mode, and the complete delivery record
defined by
[`distribution-governance.md`](./distribution-governance.md). Direct anonymous
or authenticated remote registry installation is not a supported surface while
the repository remains private.

## Commands

```bash
pnpm distribution:check
pnpm registry:sync
pnpm registry:validate
pnpm registry:check
```

- `distribution:check` rejects license, package visibility, catalog version,
  release tag, and provenance drift.
- `registry:sync` derives each package-local manifest's complete file inventory
  from its owning `packages/*` source tree.
- `registry:validate` first runs the distribution and generated-manifest drift
  checks, then runs the supported shadcn source-registry validator across the
  root catalog and every included manifest.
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

## Private Repository Status

The GitHub source-registry shorthand is retained in manifests for a future
public release, but it is not a supported installation mechanism while the
repository is private. Authorized collaborators may clone and inspect the full
repository. `pnpm registry:check` is the supported pre-publication proof: it
builds the registry locally and installs the composed pack into an isolated
consumer without access to a hosted catalog.

A later public-readiness decision must prove remote tag/SHA installation before
documentation may advertise it.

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

## Installed Provenance

Every atomic item installs a `source-provenance.json` file. The composed pack
installs `.harness/registry/pack-runtime-foundation.source.json`. The records
identify the item, catalog version, immutable release tag, repository, and
canonical license declaration. `distribution.json` is canonical;
`distribution:check` rejects drift, and `registry:check` reads all four records
from the disposable consumer. The `UNLICENSED` marker is not the final customer
source-use license. It does not replace the executed agreement, selected
ownership mode, or customer delivery record.

See [`distribution-governance.md`](./distribution-governance.md) for the
versioning, support, release, deprecation, and rollback contract.

`pnpm ci:pr` and `pnpm verify` run the fast `registry:validate` drift gate. The
network- and build-capable `registry:check` fixture stays an explicit
distribution handoff command.

## Deferred Lifecycle Behavior

Automatic upgrades, uninstall, and conflict reconciliation are intentionally
deferred. Source/version provenance exists, but it is not an automatic upgrade
or uninstall receipt. Consumers should pin a supported release, review source
diffs before overwriting owned source, and use normal version control to accept
or revert updates. For customer repositories, `managed` uses the
factory-managed update path, `customized` uses reviewed merges, and `ejected`
has no factory-managed update path.

No hosted registry service is available during private development. Local
disposable installation is the supported pre-publication proof.
