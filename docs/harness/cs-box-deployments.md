# cs-box Deployment Control Plane

This document connects the repository-owned self-hosted runtime to the
operator-owned services on `cs-box`. It records the durable automatic
deployment design and a dated implementation snapshot without turning
repository Markdown into a second live backlog.

The target is one continuously running, LAN/VPN-only staging deployment of
`main`. It is not a branch-preview platform, a public production environment,
or a replacement for Vercel.

For runtime variables, ports, container targets, and provider defaults, read
[`dokploy-staging.md`](./dokploy-staging.md). Linear's
[LAN Staging Deployment](https://linear.app/coldets/project/lan-staging-deployment-11c83d8e457f)
project owns live scope, ordering, blockers, and completion evidence.

## Two Separate Automation Paths

`cs-box` runs two control planes that must not be conflated:

1. **Application deployment** moves a reviewed `main` revision into Dokploy and
   runs the app, API, web, migrations, and staging database.
2. **Codex delivery automation** selects Linear work, builds and reviews
   branches, responds to PR feedback, and maintains the delivery queue.

Codex automation can eventually cause an application deployment indirectly:
an automation-authored PR is independently reviewed and merged to `main`, then
the application deployment workflow observes that push. Codex automation does
not call Dokploy itself and must not bypass review, exact-head signoff, or the
normal merge boundary.

## Sources Of Truth

| Concern | Source of truth |
| --- | --- |
| Self-hosted runtime and image behavior | `packages/deployment`, the root `Dockerfile`, and [`dokploy-staging.md`](./dokploy-staging.md) |
| Application topology and non-secret environment schema | The planned repository-owned `deploy/dokploy` files; these do not exist yet |
| Live delivery scope and issue status | Linear's LAN Staging Deployment project |
| Deploy-trigger implementation | A repository-owned GitHub Actions workflow; this does not exist yet |
| Dokploy project, database, deployment history, and runtime state | Dokploy on `cs-box` |
| Deployment credentials and application secrets | GitHub and Dokploy secret stores, never Git |
| Codex prompts, host overlays, runner, and systemd units | The private `.codex/automations` submodule |
| Installed Codex automation configuration | Rendered host files under `~/.codex`; installed files are never edited directly |

Repository docs own durable boundaries. Dokploy, GitHub Actions, and systemd
own current execution evidence. Linear owns changing issue status and
sequencing; do not copy its ticket queue into this document.

## Implementation Snapshot

This snapshot was verified read-only on **2026-07-30**. Revalidate it before
performing host operations.

### Implemented

- `DEPLOYMENT_RUNTIME=self-hosted` is a typed runtime with explicit deployed
  environment validation and conservative provider behavior.
- The root `Dockerfile` has independent `api`, `app`, and `web` targets with
  non-root processes and health checks.
- `pnpm deployment:smoke:self-hosted` exercises the production wrappers
  locally without consuming worktree-only runtime variables.
- Dokploy `v0.29.5` and its internal Postgres, Redis, and Traefik services are
  healthy on `cs-box`.
- A repository-scoped GitHub Actions runner named `cs-box-dokploy` is online.
  Its labels include `cs-box` and `dokploy-deploy`, and its unprivileged
  systemd user service is enabled and active.
- The installed Codex automation runner accepts all 13 source-managed role ids,
  including the stable `harness-weekly-sprint-planner` id used by the
  twice-daily next-wave planner.
- All 13 Codex systemd timers are enabled. The installed next-wave planner
  timer still uses its previous Monday `07:30` schedule until the pinned
  automation revision is deployed through the guarded apply workflow.

### Not Implemented

- No repository-owned Dokploy Compose topology or staging environment schema
  exists.
- No Dokploy-managed Harness staging project, application services, migration
  job, or staging database has been bootstrapped.
- The repository has no push-triggered deployment workflow. Its only GitHub
  Actions workflow is the manually dispatched cloud-parity check.
- No Dokploy Compose id, deploy API token, or application secret has been
  installed for a GitHub deploy trigger.
- No automatic migration, pre-migration backup, health-gated promotion,
  failed-deploy recovery, or rollback automation has been proven.
- No end-to-end staging journey has correlated a pushed Git SHA with the
  running SHA and verified browser auth plus durable state across a redeploy.

The host still has a standalone `harness-template-postgres` container outside
Dokploy's application topology. It is not the target staging database and must
not be adopted implicitly.

**Therefore, application auto-deployment is not active today.** A push or merge
to `main` does not currently change the running application on `cs-box`.

## Intended Application Deployment Flow

The initial automatic path is deliberately narrower than a public deployment
platform:

```mermaid
flowchart LR
  merge["Reviewed merge to main"] --> workflow["Deploy-only GitHub Actions workflow"]
  workflow --> runner["Repository-scoped cs-box runner"]
  runner --> api["Dokploy API on 127.0.0.1"]
  api --> build["Build one main SHA"]
  build --> migrate["Run migrations once"]
  migrate --> health["Require API readiness"]
  health --> staging["Replace LAN/VPN staging revision"]
```

The trigger contract is:

- trigger only on pushes to `main`;
- select only the repository-scoped runner with both `cs-box` and
  `dokploy-deploy` labels;
- do not check out or execute application source in the trigger job;
- call Dokploy through its loopback API, not through a public panel, webhook,
  SSH port, or application control port;
- keep builds, migrations, secrets, and application state inside Dokploy;
- pass the expected Git SHA to the deployment request and wait until that
  deployment reaches a terminal state;
- permit at most one active deployment and one pending deployment;
- never cancel an in-progress build or migration; when multiple commits arrive,
  retain only the newest pending revision;
- keep credentials masked, revocable, least-privilege, and outside runner
  service definitions; and
- provide a reversible pause that disables the trigger without deleting the
  staging project or database.

This outbound-only design is required because the Dokploy panel remains
LAN/VPN-only. GitHub does not need an inbound route to `cs-box`: the
self-hosted runner maintains the outbound GitHub connection and invokes the
local Dokploy API.

## Activation Boundary

Do not enable the push trigger until all of these facts are true:

- Git owns the complete base topology, required non-secret environment schema,
  migration command, health dependencies, and source-revision metadata.
- Dokploy owns one persistent staging database and a manually verified first
  deployment.
- The API's non-Vercel request and proxy trust boundary is explicitly verified
  for the chosen direct-LAN or trusted-proxy path.
- Required secrets exist only in the operator boundary.
- A failed migration cannot promote an API revision.
- The last known good application revision and persistent database remain
  recoverable after a failed build or unhealthy rollout.

The first deployment should be manual. Automatic deployment becomes a small
trigger around a topology and lifecycle already proven in Dokploy; it should
not be the mechanism used to discover whether the stack works.

## Activation Proof

Before calling automatic deployment complete, record evidence for:

1. a harmless push to `main` producing one Dokploy deployment for the same SHA;
2. a non-`main` push producing no deployment;
3. rapid pushes `A`, `B`, and `C` leaving `A` uninterrupted and deploying only
   the newest pending revision, `C`;
4. a failed build or migration preserving or recovering the last healthy
   revision;
5. API health, readiness, migration status, and inspectable running SHA;
6. browser sign-up/sign-in and durable organization/workspace state surviving
   an application redeploy;
7. a runner service restart and full host reboot reconnecting without public
   ingress; and
8. the documented pause and rollback procedures working as written.

Until this proof exists, describe the application path as **prepared** or
**partially implemented**, not automatic.

## Codex Automation Deployment

The Codex delivery control plane is already versioned separately in
`.codex/automations`. Its configuration deployment is an operator action:

```bash
.codex/automations/scripts/check
.codex/automations/scripts/diff-host cs-box
.codex/automations/scripts/deploy cs-box --apply
```

The apply command validates the source, renders the `cs-box` overlay, creates a
timestamped backup outside the repository, installs the prompts and runner,
reloads the systemd user manager, and enables or disables the declared timers.
Once installed, systemd starts the scheduled Codex roles automatically.

Do not edit `~/.codex/automations`, the installed runner, or installed systemd
units directly. Change the private submodule, validate it there, deploy it
through the guarded script, and update this repository's gitlink.

The read-only 2026-07-30 refresh confirmed that the installed runner's
allowlist accepts every source-managed role, so the next-wave planner has no
runner-allowlist blocker. The repository-pinned automation revision renders the
legacy `harness-weekly-sprint-planner` role at `07:30` and `19:30` with the
next-wave handoff contract, and its source checks and render smoke tests pass.
The installed timer still showed the previous Monday-only schedule at the
snapshot boundary. Treat the twice-daily schedule as source-prepared, not live,
until a guarded `deploy cs-box --apply` completes after running automations
quiesce and `systemctl --user list-timers --all "harness-*"` reads back both
daily elapses. This distinction does not enable or block application
deployment, but it controls claims that the twice-daily planning loop is
active.

## Safe Inspection

These checks reveal control-plane state without reading secrets:

```bash
gh workflow list --all
gh api repos/conacts/harness-template/actions/runners \
  --jq '.runners[] | {name, status, busy, labels: [.labels[].name]}'

ssh "$CS_BOX_HOST" \
  'systemctl --user is-active github-actions-runner-cs-box.service'
ssh "$CS_BOX_HOST" \
  'systemctl --user list-timers --all "harness-*"'
ssh "$CS_BOX_HOST" \
  'docker service ls --format "{{.Name}}\t{{.Replicas}}\t{{.Image}}"'
```

Do not print runner credentials, Dokploy tokens, Compose ids, application
secrets, database credentials, or complete container environments while
collecting deployment evidence.
