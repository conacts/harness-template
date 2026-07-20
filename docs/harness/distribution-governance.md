# Distribution Governance

This document owns the durable license, visibility, versioning, release,
support, provenance, deprecation, and rollback policy for the repository and
its source registry.

## Visibility And Audience

`conacts/harness-template` is private during active development. Its current
audience is authorized maintainers, contributors, and internal consumers. The
full reference checkout and source registry are pre-publication artifacts, not
an anonymously available product or support commitment.

Changing the repository to public requires a separate readiness decision that
revalidates licensing, security intake, release support, registry installation,
and documentation. Repository visibility controls access to GitHub; it does
not narrow the rights already granted to a recipient by the MIT license.

## License

The repository and every distributed source-registry item use the MIT license.
Root and workspace package manifests declare `MIT` while remaining
`private: true` because the workspaces are copied as source rather than
published independently to npm.

An authorized consumer controls and may modify its installed copy under MIT.
Copyright is not transferred, and MIT permits redistribution. Do not describe
source installation as transferring ownership of the upstream copyright.

## Catalog Versioning

The registry uses one catalog-wide SemVer version. Atomic items and composed
packs do not have independent release lines yet.

Before `1.0.0`:

- increment the patch version for compatible fixes and documentation
  corrections;
- increment the minor version for new capabilities and for compatibility
  changes;
- identify every compatibility change prominently in release notes; and
- support only the latest tagged minor release line.

At and after `1.0.0`, ordinary SemVer applies: major for breaking changes,
minor for compatible additions, and patch for compatible fixes.

The `main` branch, pull-request heads, and other untagged commits are
development snapshots. They are reproducible when pinned by SHA but are not
supported releases. Release tags use `v<catalogVersion>` and are immutable.

## Source Provenance

[`distribution.json`](../../distribution.json) is the canonical release-policy
record. Every atomic item installs `source-provenance.json`; the composed pack
installs `.harness/registry/pack-runtime-foundation.source.json`. Each record
names:

- the registry item or pack;
- the catalog version and immutable release tag;
- the upstream repository; and
- the license.

`pnpm distribution:check` rejects root/workspace metadata or provenance that
disagrees with the canonical record. `pnpm registry:check` reads the provenance
from a disposable consumer after installation. The release tag resolves the
catalog version to the exact release commit recorded by the GitHub release.

The provenance record identifies upstream source. It does not claim that a
consumer's locally modified copy is byte-for-byte identical to that release.

## Release Runbook

The designated repository maintainer is the release operator and approval
owner. Automation may prepare checks and release notes but may not approve a
release.

For a release:

1. select the catalog version according to this policy;
2. update `distribution.json`, the root package version, every provenance
   record, and release notes together;
3. identify additions, fixes, compatibility changes, deprecated items,
   security relevance, and required consumer action;
4. run `pnpm distribution:check`, `pnpm registry:validate`,
   `pnpm registry:check`, and `pnpm invariants:check:strict`;
5. push the exact commit and run `pnpm signoff:ci`;
6. confirm `signoff/ci` succeeded for that exact pushed SHA;
7. create the immutable `v<catalogVersion>` tag and GitHub release at that SHA;
   and
8. record the operator, tag, commit SHA, verification results, affected items,
   and compatibility notes in the GitHub release.

A catalog version is supported only after the tag and GitHub release exist.
Do not move, replace, or reuse a release tag.

## Deprecation And Compatibility

Deprecation belongs to the release operator. Release notes must name the
deprecated item or behavior, the supported replacement, expected consumer
action, and the earliest release in which removal may occur. Before `1.0.0`, a
removal is a minor-version compatibility change. At and after `1.0.0`, removal
requires a major version.

The source registry does not provide automatic upgrade, merge, or uninstall
semantics. Consumers review source diffs and use their own version control to
accept, adapt, or revert changes.

## Rollback Runbook

Do not roll back by moving or deleting a normal release tag.

1. mark the defective GitHub release as withdrawn or deprecated and describe
   the impact;
2. prepare a corrective patch release that reverts or fixes the regression;
3. run the full release verification and exact-head signoff again;
4. publish the corrective immutable tag and release; and
5. tell consumers to revert the copied source in version control or reinstall
   the prior pinned release.

Delete a release only for an exceptional legal or active-security reason. The
maintainer must record the reason and retained evidence privately before doing
so.

## Security And Support

[`SECURITY.md`](../../SECURITY.md) defines the current internal reporting path.
There is no public disclosure program, bounty program, or guaranteed response
or remediation SLA. Security and support policy must be reconsidered before
the repository becomes public.
