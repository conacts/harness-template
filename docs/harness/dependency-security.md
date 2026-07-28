# Dependency Security

This document owns dependency-advisory evidence for the repository. It complements
the repository threat model: an upstream advisory is a signal to investigate and
patch, while exploitability still depends on the code path and inputs the
repository exposes.

## Operator Report

Run the live report explicitly:

```bash
pnpm security:advisories
pnpm --silent security:advisories -- --pretty
```

The command runs `pnpm audit --json` and prints a normalized JSON document for
the complete dependency graph, including development and build tooling.
Use the silent form when another tool needs to parse stdout without pnpm's script
header.

It includes:

- the current advisory id, package, severity, fixed-version range, and dependency
  paths reported by pnpm;
- the owning workspace, reachability classification, disposition, justification,
  expiry, evidence paths, and tracking issue from
  [`security/dependency-advisories.json`](../../security/dependency-advisories.json);
- unclassified active advisories;
- classifications whose expiry has passed; and
- inactive classifications that should be removed after their advisory is no
  longer present.

Active, unclassified, and expired advisories remain visible but do not change the
command's exit status. An invocation or document-format failure returns non-zero.
The report is intentionally non-gating and uses the live npm advisory service, so
it must not be added to `ci:pr`, exact-head signoff, a frozen-lockfile install, or
another deterministic source check.

Use the report in scheduled maintenance and release review. Attach or summarize
the JSON evidence in the owning Linear issue or pull request. The release operator
must review every active unclassified or expired entry; the report itself does
not approve risk, publish a release, or claim that an advisory is exploitable.
HAR-63 owns recurring automation and escalation policy.

Tests can supply saved pnpm output without using the network:

```bash
node scripts/dependency-advisory-report.mjs \
  --audit-json ./audit.json \
  --policy ./security/dependency-advisories.json
```

## Classification Contract

Every temporary active classification must name:

- one GitHub advisory id and affected package;
- an owning workspace or the repository-maintenance owner for a dependency
  shared across unrelated workspaces;
- current reachability: `runtime-exposed`, `runtime-not-reachable`,
  `build-only`, `development-only`, or `unknown`;
- a bounded disposition;
- a concrete justification based on current source;
- an expiry date no later than the next planned review;
- the upstream fixed-version range;
- one tracking issue; and
- repository-relative evidence paths.

Classifications are temporary evidence, not permanent allowlists. Re-evaluate the
dependency path and source evidence whenever the lockfile, the owning package, or
the advisory changes. The report verifies that evidence paths are readable files
and that a workspace owner prefixes every live audit dependency path. A
classification with a path through another workspace must instead use
`repository-maintainers`; this keeps ownership unambiguous when an advisory is
shared across unrelated workspaces. It also compares the recorded fixed-version
range with the live advisory. Ownership or fixed-version drift makes the
advisory unclassified. Remove an inactive classification rather than retaining
historical exceptions in the current policy.

Use `runtime-not-reachable` only when source proves the vulnerable operation or
attacker-controlled input path is absent. If that proof is incomplete, use
`unknown` or `runtime-exposed`. A package appearing in `pnpm audit` does not by
itself prove exploitation, and a mitigation does not replace a compatible
upstream patch.

## Update Rules

- Keep directly used framework families aligned at one reviewed patch release.
- Inspect the entire lockfile path. A safe direct version does not remediate an
  older nested copy.
- Prefer a compatible upstream release. Use a workspace-level pnpm override only
  when an upstream package pins an affected transitive copy and the replacement
  has been tested against the repository.
- Keep the direct manifest pins and the override visible together so a later
  dependency refresh cannot silently restore the affected copy.
- Run `pnpm workspace:check` after any manifest or lockfile change.
- Run package typechecks/builds and the smallest runtime or rendering tests that
  exercise an overridden framework dependency.

The current Next.js remediation pins the directly used family to `16.2.12` and
uses the workspace override for all `next` copies. The override is required
because the installed `@react-email/ui@6.9.0` and current `6.9.1` release both
declare an exact `next@16.2.6` dependency. This closes the affected `<16.2.11`
copies associated with the
[proxy bypass](https://github.com/advisories/GHSA-6gpp-xcg3-4w24),
[Server Actions denial of service](https://github.com/advisories/GHSA-m99w-x7hq-7vfj),
[custom-server SSRF](https://github.com/advisories/GHSA-89xv-2m56-2m9x), and
[rewrite SSRF](https://github.com/advisories/GHSA-p9j2-gv94-2wf4). Recheck the
override after every React Email update and remove it once the upstream package
selects a patched Next.js release.

The workspace also overrides `js-yaml` to `4.3.0` because
`@redocly/openapi-core@1.34.17` pins the vulnerable `4.2.0` release exactly.
The OpenAPI client generator is an executed repository tool, so development
dependencies are part of this report’s security boundary. Remove the override
after Redocly selects a patched release.
