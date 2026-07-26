# Deployment Support Policy

This policy assigns one job to each deployment environment. It prevents the
self-hosted staging runtime from becoming a second cloud platform and keeps
deployment-specific behavior explicit.

Read this file before adding a deployment target, changing which environment
owns a capability, or adding provider-specific deployment behavior. Use
[`deployment.md`](./deployment.md) for Vercel operations and
[`dokploy-staging.md`](./dokploy-staging.md) for the bounded Dokploy runbook.
Linear owns live implementation scope and ordering; this file owns the durable
decision boundary.

## Decision

The supported deployment model is:

- isolated local worktrees for development and agent verification;
- Vercel Git deployments for pull-request previews;
- one long-running Dokploy deployment of `main` for stable LAN/VPN staging; and
- Vercel for customer-facing production.

These environments are complementary, not interchangeable. The repository
does not promise a provider-neutral deployment layer or feature parity between
Vercel and Dokploy.

Use the following terms consistently:

- **local** means an isolated developer or agent worktree;
- **preview** means an ephemeral Vercel deployment for one pull request;
- **staging** means the persistent Dokploy deployment of `main`; and
- **production** means the customer-facing Vercel environment.

Do not call Vercel previews "staging" or create Dokploy branch previews. That
language obscures resource ownership and makes parity work appear necessary.

## Environment Responsibilities

| Environment | Compute owner | Data boundary | Lifetime | Supported purpose |
| --- | --- | --- | --- | --- |
| Local worktree | Harness-managed local processes | One derived, isolated local database per worktree | Disposable with the worktree | Implementation, tests, browser debugging, and agent verification |
| Vercel preview | Vercel Git deployment for the pull-request branch | One isolated logical database or provider-native database branch per pull request | Ephemeral; removed after the pull request closes, with a TTL fallback | Remote review of one proposed change |
| Dokploy staging | One `main` deployment on `cs-box` | One persistent staging database | Long-running and updated in place | Stable integration, LAN/VPN debugging, and demonstration of current `main` |
| Vercel production | Vercel production deployment | Production-only managed data resources | Persistent | Customer-facing traffic |

The matrix assigns ownership; it does not claim that every provisioning or
cleanup automation already exists. A target is usable only when its live Linear
issue and verification evidence say it is implemented.

No environment may read another environment's secrets or mutable data by
default. In particular:

- local worktrees never pull production variables;
- previews never use the production database or production provider
  credentials;
- Dokploy staging never mounts active worktrees or their `.harness` state; and
- production does not depend on `cs-box`.

## Capability Ownership

A capability belongs to the narrowest environment that needs it:

- Worktree isolation, local tooling, and direct debugging belong to the
  harness.
- Pull-request compute, branch-paired application URLs, and preview promotion
  belong to Vercel.
- Preview data automation owns database provisioning and cleanup only. It does
  not require a new paid database server, object-storage bucket, or provider
  account for every pull request.
- Dokploy owns a reproducible, restart-safe deployment of current `main` plus
  its persistent staging database.
- Production scaling, edge behavior, public routing, and production provider
  integrations belong to Vercel or the selected production provider.

Do not add a common provider interface merely because two targets can perform
similar operations. Share product behavior and pure configuration vocabulary;
keep orchestration, credentials, resource lifecycle, and platform capabilities
with the environment that owns them.

## Dokploy Completion Boundary

Dokploy staging is complete when all of the following are true:

1. App, API, and web images are built from and identify the same `main` commit.
2. A repository-owned deployment definition can reconstruct the non-secret
   topology.
3. One migration step from that same revision runs safely before the API is
   declared ready.
4. The staging database survives application replacement and host or database
   container restart.
5. The documented app, API, and web endpoints work across the approved LAN/VPN
   boundary, and the deployment has no unintended public ingress.
6. Health, readiness, revision, and redacted logs are inspectable without
   entering an application container.
7. A failed rollout leaves the prior healthy revision running or recoverable
   through a documented rollback.
8. Dokploy and the application stack return after a controlled `cs-box`
   reboot.
9. Base staging starts without optional third-party credentials, and enabled
   provider modes identify themselves honestly.

After this boundary is met, Dokploy enters maintenance mode. Fix broken
criteria, security issues, supported dependency updates, and observed staging
blockers. Do not keep expanding Dokploy because Vercel exposes another
capability.

### Explicit Dokploy Non-Goals

The following are not part of the staging contract:

- automatic per-branch or per-pull-request Dokploy deployments;
- branch-specific Dokploy databases, domains, or buckets;
- customer production traffic;
- public platform hosting for arbitrary repositories;
- multi-region, edge, autoscaling, or zero-downtime platform parity;
- a generalized deployment control plane or provider abstraction;
- Vercel preview promotion, related-project emulation, Queues emulation, or
  feature-by-feature provider replacement; and
- self-hosting every external service solely to remove a cloud dependency.

Any proposal that needs one of these outcomes changes this policy rather than
quietly extending the staging runbook.

## Preview Data Lifecycle

Vercel preview compute is useful only when its mutable data is isolated and
bounded. Preview database automation must satisfy this contract:

1. Derive a deterministic resource identity from the repository and pull
   request, not from a workstation or worktree path.
2. Create or reuse one isolated logical database or provider-native branch.
   Do not provision a dedicated paid database server for each pull request
   unless an approved exception requires it.
3. Apply migrations from the exact preview revision. Seed only synthetic,
   non-sensitive fixtures when the reviewed workflow requires data.
4. Give the preview only preview-scoped credentials. Never copy production
   secrets or production customer data.
5. Make create, lookup, migration, and delete operations idempotent and
   observable with redacted diagnostics.
6. Delete the resource when the pull request closes or is abandoned. Also
   enforce a maximum lifetime so missed close events cannot leak resources.
7. Run a reconciliation job that finds orphaned resources and removes them
   after the same safety checks.
8. Enforce a maximum active-resource count and cost budget. Refuse new
   provisioning loudly when either limit is reached.

Object storage does not default to one bucket per preview. Prefer one
non-production bucket with deterministic, preview-scoped prefixes and lifecycle
expiry when preview object storage becomes necessary. Use a separate bucket
only when an isolation or provider constraint proves that prefixes are
insufficient.

This is a future enablement boundary, not a claim that Preview object storage
is currently supported. Until the storage object-key contract incorporates
pull-request identity and cleanup can expire that namespace, Preview must not
receive Blob credentials.

Closing a pull request must not depend on successful resource deletion.
Cleanup failures remain visible and retryable until reconciliation succeeds.

## Expansion Decision Test

Before adding deployment behavior, answer all of these questions in the owning
Linear issue:

1. Which environment in the responsibility matrix owns the behavior?
2. Is a currently supported workflow blocked without it? Name that workflow
   and the observed failure.
3. Is this a missing completion criterion, or an expansion beyond the target's
   boundary?
4. Why can the existing owner—local harness, Vercel preview, Dokploy staging,
   or Vercel production—not satisfy the need without repository changes?
5. Does the change create a new credential, long-lived service, paid resource,
   or cleanup obligation?
6. What deterministic provision, inspection, rollback, and cleanup evidence
   will prove the lifecycle?
7. For Dokploy specifically, is the change necessary for stable `main` staging
   to remain useful?

If the answer to question 2 or 7 is no, do not add the behavior to Dokploy. If
the proposal changes an environment's responsibility, update this policy in
the same pull request before implementation.

## Review Enforcement

Phase 1 enforcement is intentionally documentation- and review-based:

- `AGENTS.md` makes this policy required reading for deployment changes.
- Deployment issues name the target, blocked workflow, resource lifecycle,
  cost boundary, and verification evidence.
- Pull requests state whether they preserve or change the responsibility
  matrix.
- Reviewers reject undocumented target expansion and implicit parity work.
- Linear retains live status, order, blockers, and acceptance criteria; this
  document does not copy that queue.

Mechanical target declarations and repository checks may be added later, after
the policy survives real implementation work. They should encode this boundary,
not introduce another deployment platform abstraction.
