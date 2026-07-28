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
pnpm registry:graph
pnpm registry:graph:check
pnpm registry:sync
pnpm registry:validate
pnpm registry:check
```

- `distribution:check` rejects license, package visibility, catalog version,
  release tag, and provenance drift.
- `registry:graph` prints the deterministic versioned source-package graph as
  JSON. `registry:graph:check` fails when graph, closure, qualification, or
  ownership findings exist.
- `registry:sync` derives each package-local manifest's complete file inventory
  from its owning `packages/*` source tree.
- `registry:validate` first runs the distribution and generated-manifest drift
  checks, validates the semantic source graph, then runs the supported shadcn
  source-registry validator across the root catalog and every included
  manifest.
- `registry:check` builds the registry and installs every qualified pack through
  the root-owned shadcn CLI into a separate disposable compatible pnpm
  workspace. Each fixture installs normal npm dependencies and runs workspace,
  architecture, typecheck, build, focused unit, provenance, collision, and
  install-isolation gates.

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
| Capability | `capability-access` | Read-only authorization policy and injected access readers. |
| Capability | `capability-tools` | Typed tool definitions, permission metadata, validation, and AI SDK adapters. |
| Provider | `provider-vercel-queues` | Vercel Queues topics, publisher, consumer, environment contract, and test helpers. |
| Pack | `pack-runtime-foundation` | Composition of the three atomic pilot items; owns no hidden source. |
| Pack | `pack-agent-contracts` | Access and Tools roots with Actions resolved transitively; owns no product-specific mutation, provider, or transport wiring. |

Every installed file has an explicit root-relative target, making the items
universal rather than dependent on a React framework or `components.json`.
Workspace and external dependencies remain in the installed package manifests.
The registry does not act as a replacement package manager.

The root workspace owns the pinned shadcn CLI as development tooling. Registry
commands must not depend on `packages/ui` or another installable capability.

## Source Graph Contract

The source graph is computed, not checked in. Its versioned JSON is the shared
input for later hosted delivery and retained materialization work. Derivation
starts at the root `registry.json` and combines:

- repository classification and prospective item names;
- workspace package manifests and every dependency section;
- package-local and pack registry manifests;
- internal `registryDependencies`;
- distribution policy and installed provenance ownership; and
- the small candidate-disposition file for non-derivable deferral decisions.

Stable item and workspace owner ids are based on registry item and package
names. Repository-relative source paths remain attributes, so a future source
move does not silently create a new logical owner. The report contains atomic,
pack, workspace, and npm nodes; registry, pack-composition, runtime, optional,
peer, development-prerequisite, and npm edges; normalized file claims; derived
pack closure; qualification evidence; and stable findings. It contains no
timestamp, absolute checkout path, generated success claim, or copied file
body.

Selected hard repository-invariant findings are imported as bounded graph
findings at their owning workspace path. A pack whose closure or compatible
consumer prerequisites touch that workspace cannot qualify until the
classification contradiction is resolved.

Runtime `@repo/*` dependencies must have matching internal registry edges and
must close inside a qualified pack. Development-only configuration workspaces
remain explicit compatible-consumer prerequisites rather than installable
runtime items. External npm edges come directly from the installed package
manifests; the registry does not maintain another dependency list.

`registry.eligible` candidates without a qualified root item remain
reference-only candidates. `registry/candidates.json` records only
non-derivable exceptions: Connectors are deferred to HAR-100. An explicit
deferral vetoes every pack whose transitive closure contains that item, even
when the item is already published. Reference apps, journeys, examples, and
registry-ineligible workspaces may supply evidence or a compatible consumer
baseline, but they cannot satisfy a pack's runtime source closure.

## Qualified Packs

Qualification is scoped to what a pack actually owns:

| Pack | Source-derived evidence boundary |
| --- | --- |
| `pack-runtime-foundation` | Logger has no product mutation; Actions is declarative; Queues owns and tests its explicit provider side-effect boundary. Product authorization, audit, and journeys are not part of this primitive composition. |
| `pack-agent-contracts` | Access evaluates permissions through read-only injected readers; Actions declares capability metadata; Tools declares permission, approval, schema-validation, and execution contracts. The pack contains no concrete product action, mutation, provider call, durable audit write, or product journey, so those lifecycle obligations are intentionally not applicable. |

Domain packs remain reference-only until their complete authorization, action,
audit, side-effect, journey, runtime dependency, and clean-consumer evidence is
closed. Eligibility or full-reference journey evidence alone does not qualify a
pack.

An atomic item reported as `qualified` has source, ownership, and dependency
closure exercised inside at least one qualified pack and its compatible
consumer baseline. That status does not claim a separate standalone fixture or
support arbitrary consumers outside those pack prerequisites.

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
builds the registry locally and installs each qualified pack into its own
isolated consumer without access to a hosted catalog.

A later public-readiness decision must prove remote tag/SHA installation before
documentation may advertise it.

The qualified packs target a compatible pnpm workspace that already supplies
the kernel TypeScript and Vitest configuration packages and uses the `@repo/*`
scope. A future starter pack may distribute that larger baseline; the current
proof does not imply that every arbitrary repository is a compatible target.

## Safety Boundaries

Registry items:

- install only beneath their owning `packages/*` paths;
- use repository-owned file claims only; inline file bodies and shadcn
  dependency, environment, CSS, Tailwind, or inheritance mutations are
  forbidden and their values are redacted from graph diagnostics;
- preserve package-local workspace and npm dependency fields;
- reject `preinstall`, `install`, `postinstall`, `preprepare`, `prepare`, and
  `postprepare` scripts in every install-relevant workspace before an item or
  pack can qualify;
- do not create `.env`, `.env.local`, credentials, or production values;
- do not edit root action, API, CLI, journey, or generator catalogs;
- do not silently register product behavior in the receiving application.

The disposable fixture keeps a sentinel root action catalog, rejects existing
registry targets before installation, localizes every internal dependency in
the derived closure, and rejects any forbidden app, API, journey, generator,
environment, credential, runtime-state, symlink, or parent-worktree reference
created by installation. Source imports cannot use absolute or local-file
specifiers, and literal TypeScript import-type references participate in the
same direct-dependency validation as runtime imports, declaration imports,
`require.resolve`, and `import.meta.resolve` package lookups. Relative imports
must remain inside their owning workspace, and non-test/config source outside
`src/` retains runtime dependency rules. Source/target paths must remain
portable across POSIX and Windows names, including case, reserved device names,
trailing dot/space aliases, and alternate data stream syntax. The fixture
compares the pre/post install tree with the graph's exact file claims,
snapshots the complete dependency-installed tree around package typecheck,
build, unit, and verification tasks while excluding only declared Turbo caches,
Vitest caches, and package build-output roots, verifies every installed file
byte-for-byte against its canonical repository source, and verifies every
installed package dependency map. The clean-install proof never passes
shadcn's overwrite flag.

## Installed Provenance

Every atomic item installs a `source-provenance.json` file. Each composed pack
installs its own `.harness/registry/<pack>.source.json` record. The records
identify the item, catalog version, immutable release tag, repository, and
canonical license declaration. `distribution.json` is canonical;
`distribution:check` rejects drift, and `registry:check` reads exactly the
records in each installed pack closure from its disposable consumer. The
`UNLICENSED` marker is not the final customer source-use license. It does not
replace the executed agreement, selected ownership mode, or customer delivery
record.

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
