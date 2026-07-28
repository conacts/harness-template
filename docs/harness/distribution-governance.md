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
not grant source-use, delivery, or redistribution rights.

## License

The repository and every source-registry item use `UNLICENSED` as the canonical
private, non-open-source marker. Root and workspace package manifests declare
`UNLICENSED` and remain `private: true`; provenance records repeat the same
declaration.

`UNLICENSED` is an implementation marker, not the final customer commercial or
source-use license. It does not authorize external source delivery or
redistribution. A customer source delivery requires an executed source-use
agreement approved by the repository owner and one recorded ownership mode from
the policy below. This repository contract does not draft, replace, or infer
the legal agreement.

Authorized maintainers, contributors, and internal consumers may work with the
source only under rights granted separately by the repository owner.
Installation proof, provenance, or access to the private repository does not
transfer upstream copyright.

## Customer Source Delivery

The customer repository lives in the customer's GitHub organization and gives
the customer technical control of the source enumerated in its delivery record.
The executed agreement controls legal source-use, ownership, redistribution,
and sublicensing rights. The ownership mode controls the factory's operational
access, support, update, security, and exit behavior; it is not a substitute for
those legal terms.

Every delivery selects exactly one mode:

| Mode | Customer control and factory access | Support boundary | Update path | Security responsibility | Exit consequence |
| --- | --- | --- | --- | --- | --- |
| `managed` | The customer operates the delivered repository and requests changes through the factory-managed path. The factory retains the access required by the agreement. A direct customer change outside that path moves the repository to `customized` until reviewed. | The factory supports the attributable, currently supported release and its managed integration boundary. Customer data, credentials, provider accounts, and unreported local changes stay outside that promise. | The factory prepares and applies reviewed updates from immutable releases. | The factory owns supported-baseline advisories and fixes; the customer owns credentials, data, provider configuration, and safe operation. | Transition to `customized` for customer-owned changes or `ejected` to end factory management. |
| `customized` | The customer may operate and modify the delivered source. Factory access is retained only as the agreement requires. Customer changes remain customer-controlled and are not silently incorporated into the canonical factory. | The factory supports the attributable upstream baseline and separately agreed integration work, not defects introduced by customer modifications. | Updates arrive as reviewed merges against the customer's branch. The customer owns conflict resolution and acceptance. | The factory owns upstream-baseline findings; the customer owns its changes, merge decisions, deployment, and resulting security posture. | Return to `managed` only after review against a supported release, or choose `ejected`. |
| `ejected` | The customer operates, modifies, and maintains the delivered source independently. Factory repository, deployment, and provider access is removed. | No continuing factory support or response commitment applies unless a new agreement says otherwise. | No managed or automatic update path remains. The customer may independently evaluate later releases. | The customer owns operation, monitoring, patching, incident response, recovery, and all modifications. | Re-entry requires a new agreement, current-release review, and explicit technical onboarding. |

Changing modes is a recorded lifecycle event, not an undocumented support
interpretation. Preserve the prior delivery record, record the new mode and
effective time, and complete the access changes named above. Do not call a
repository managed while unreviewed customer changes or removed factory access
make that claim false.

### Delivery Record

Each customer delivery or mode transition must produce a durable record with
the fields named by `distribution.json`:

- `agreementReference`: a stable non-secret reference to the executed terms,
  not the agreement contents;
- `ownershipMode`: `managed`, `customized`, or `ejected`;
- `catalogVersion`, `releaseTag`, `sourceRepository`, and `sourceCommit`: the
  immutable upstream release identity;
- `includedItems`: the exact generated application, packages, registry items,
  and other source included in the delivery;
- `modificationState`: whether the delivered source matches the release or
  contains reviewed customer changes;
- `recipientRepository` and `recipientCommit`: the customer-owned destination
  and immutable commit identifying the exact source snapshot delivered there;
- `deliveredAt`; and
- `deliveryOperator`.

The delivered source consists only of the enumerated customer repository
snapshot and the documentation, manifests, and provenance required to operate
it. The factory retains its automation control plane, private source registry,
release infrastructure, credentials, legal records beyond the safe agreement
reference, unrelated factory source, and every other customer's source. A
customer modification is not factory-authored provenance unless it is reviewed
and accepted into a later immutable factory release.

Internal candidate artifacts may be built and published privately before a
customer agreement is executed. They must retain the canonical release and
provenance metadata, stay access-controlled, and must not be represented as a
customer source delivery.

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
record, including the closed ownership-mode set and required delivery-record
fields. Every atomic item installs `source-provenance.json`; each composed pack
installs a distinct `.harness/registry/<pack>.source.json`. Each record names:

- the registry item or pack;
- the catalog version and immutable release tag;
- the upstream repository; and
- the canonical license declaration.

`pnpm distribution:check` rejects root/workspace metadata or provenance that
disagrees with the canonical record and rejects a missing or altered customer
source policy. `pnpm registry:check` reads each qualified pack's exact
provenance closure from its own isolated disposable consumer after
installation. The release tag resolves the catalog version to the exact release
commit recorded by the GitHub release.

The distribution-policy schema and installed-provenance schema have independent
versions. Expanding repository policy does not rewrite an otherwise complete
immutable provenance record; change the provenance schema only when its own
installed fields change.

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
4. run `pnpm distribution:check`, `pnpm registry:graph:check`,
   `pnpm registry:validate`, `pnpm registry:check`, and
   `pnpm invariants:check:strict`;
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
or remediation SLA. Customer support and security responsibility follow the
recorded ownership mode above and the executed agreement. Security and support
policy must be reconsidered before the repository becomes public.
