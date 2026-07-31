# Dokploy Staging Runtime

This is the bounded contract for running the current `main` branch on the
`cs-box` home server. It is a LAN/VPN staging target for debugging and team use,
not a replacement for Vercel and not a customer-facing production environment.

Read [`cs-box-deployments.md`](./cs-box-deployments.md) for the current
implementation snapshot, automatic `main` deployment design, activation proof,
and the separate Codex automation control plane.

## Scope

The first useful deployment consists of:

- the product app from `apps/app`;
- the API from `apps/api`;
- the marketing/docs app from `apps/web`;
- one separately managed, persistent Dokploy Postgres database; and
- one migration step that must succeed before the new API revision becomes
  healthy.

React Email preview and Drizzle Studio are optional operator tools. They are
not part of the application health contract and should remain stopped unless
actively needed.

The deployed revision comes from `main`. Codex worktrees stay on their current
host and continue using the local harness; Dokploy receives source through the
repository deployment flow rather than mounting active agent worktrees.

## Runtime Selection

Set this value in every deployed app:

```txt
DEPLOYMENT_RUNTIME=self-hosted
NODE_ENV=production
```

`self-hosted` means:

- app env validation accepts explicit stable URLs without any `HARNESS_*`
  variables;
- root `harness exec` wrappers preserve the container env rather than loading a
  worktree `.harness` bundle;
- harness-only agent tools and process-local storage are disabled;
- shared ingress rate-limit storage is required; and
- Vercel Queues remain disabled.

Omitting `DEPLOYMENT_RUNTIME` keeps normal local behavior unless Vercel system
variables are present. Existing Vercel projects therefore continue to infer
the Vercel runtime.

## Address And Port Contract

The operator supplies the staging host or IP. Do not commit it or derive it from
a developer workstation.

Use these deterministic service ports as the initial allocation:

| Port | Service                       |
| ---- | ----------------------------- |
| 4100 | product app                   |
| 4101 | API                           |
| 4102 | marketing/docs app            |
| 4103 | React Email preview, optional |
| 4104 | Drizzle Studio, optional      |
| 4105 | reserved                      |

Set each deployed app's `PORT` to its allocated value. The app and web
wrappers preserve that explicit value, use their worktree-derived
`HARNESS_*_PORT` as the local fallback, and use port `3000` only when neither
value is available.

Set these values on the API service:

```txt
HOST=0.0.0.0
PORT=4101
```

The API intentionally defaults to `127.0.0.1` outside self-hosted deployments.
Its self-hosted environment contract requires `HOST=0.0.0.0` so Dokploy and
Traefik can reach the process through the container network.

Prefer routing the stable app, API, and web origins through Dokploy's Traefik
network. If direct host ports are temporarily used for IP-based staging, the
firewall must allow them only from the trusted LAN and VPN networks. Never add
an unrestricted Docker port publish as a shortcut.

The current self-hosted request mode is `direct-peer`: the API ignores every
caller forwarding header and derives identity from its immediate transport
peer. A direct fixed-port request therefore receives its LAN/VPN peer identity.
If Traefik fronts the API, requests safely share the Traefik peer bucket; do
not enable a configurable forwarding header merely to recover browser
granularity. A future trusted-proxy mode must separately allowlist the proxy
peer and require that proxy to overwrite forwarded identity.

Configure all three stable origins explicitly:

```txt
NEXT_PUBLIC_APP_URL=http://STAGING_HOST:4100
NEXT_PUBLIC_API_URL=http://STAGING_HOST:4101
NEXT_PUBLIC_WEB_URL=http://STAGING_HOST:4102
BETTER_AUTH_URL=http://STAGING_HOST:4101
```

`BETTER_AUTH_URL` must exactly equal `NEXT_PUBLIC_API_URL`. These examples use
HTTP only because the current trust boundary is a private LAN/VPN. Prefer
Traefik-managed HTTPS before expanding access or handling sensitive data.

After `pnpm db:setup`, verify the production wrappers locally with:

```bash
pnpm deployment:smoke:self-hosted
```

The smoke command removes all `HARNESS_*` variables, builds the repository in
`self-hosted` mode, starts the real API production wrapper plus the app and web
standalone servers on isolated ports, verifies all three through a non-loopback
network interface, and then stops every process it started. The app and web
servers run with the same `HOSTNAME=0.0.0.0` ingress contract as their container
targets rather than the loopback-only local `next start` scripts. The smoke
uses the current harness database and secrets only as local test inputs; it
does not create or alter deployment configuration.

## Container Image Targets

The root `Dockerfile` is the application runtime boundary. It uses the
repository root as its build context, installs the pruned pnpm workspace with
the frozen lockfile, and exposes four independent final stages:

| Docker stage | Image purpose          | Default port | Runtime command              |
| ------------ | ---------------------- | ------------ | ---------------------------- |
| `migration`  | one-shot DB migration  | none         | Drizzle migration runner     |
| `app`        | product application    | `4100`       | Next.js standalone server    |
| `api`        | Hono/Nitro API         | `4101`       | Nitro Node production server |
| `web`        | marketing/docs         | `4102`       | Next.js standalone server    |

Each final image:

- runs as the unprivileged `node` user;
- defaults to `DEPLOYMENT_RUNTIME=self-hosted` and `NODE_ENV=production`;
- carries an OCI title plus source, revision, version, and creation labels;
- excludes Git metadata, `.env` files, `.harness`, `.codex`, `.agents`,
  browser state, local logs, and build caches.

The three long-lived images expose only their assigned container port and carry
a service-specific Docker health check (`/ready` for the API). The migration
image exposes no port. It includes the repository migration journal and
the production Drizzle/Postgres runtime from the same pruned source revision,
runs `node packages/db/scripts/migrate.mjs`, and exits.

`Dockerfile.agent` remains the disposable agent-shell baseline. Do not select
it for an application deployment.

### Build Inputs

Next.js browser variables are compiled into client bundles. Supply the three
stable public origins as non-secret Docker build arguments and repeat them as
runtime environment variables:

```txt
NEXT_PUBLIC_API_URL=http://STAGING_HOST:4101
NEXT_PUBLIC_APP_URL=http://STAGING_HOST:4100
NEXT_PUBLIC_WEB_URL=http://STAGING_HOST:4102
```

Changing one of these origins requires rebuilding the app and web images.
Secrets such as `DATABASE_URL`, `BETTER_AUTH_SECRET`, and
`INGRESS_RATE_LIMIT_IDENTITY_SECRET` are runtime variables only. Never put them
in Docker build arguments.

Optional non-secret OCI build arguments are:

```txt
OCI_CREATED=<ISO-8601 build time>
OCI_REVISION=<full Git SHA>
OCI_SOURCE=<repository URL>
OCI_VERSION=<release or deployment identifier>
```

For a local build:

```bash
export NEXT_PUBLIC_API_URL=http://STAGING_HOST:4101
export NEXT_PUBLIC_APP_URL=http://STAGING_HOST:4100
export NEXT_PUBLIC_WEB_URL=http://STAGING_HOST:4102
export OCI_REVISION="$(git rev-parse HEAD)"
pnpm container:build
```

The service-specific forms are `pnpm container:build:migration`,
`pnpm container:build:api`, `pnpm container:build:app`, and
`pnpm container:build:web`.

### Compose Topology And Validation

The repository-owned Compose stack is the canonical staging bootstrap
boundary. Do not create three long-lived Dokploy Applications as a substitute:
independent Applications cannot enforce one migration, service ordering, or a
same-revision rollout across the app, API, and web targets.

The canonical files are
[`deploy/dokploy/compose.yml`](../../deploy/dokploy/compose.yml),
[`deploy/dokploy/.env.example`](../../deploy/dokploy/.env.example), and their
local [operator guide](../../deploy/dokploy/README.md). The Compose application
builds four Docker targets from one required `OCI_REVISION`. It does not embed
Postgres: all jobs join the external `dokploy-network` and use the internal
connection URL of a separately managed Dokploy database.

The `migration` service has no published port and does not restart. The API
depends on its `service_completed_successfully` result, and the product app
depends on API health. A failed migration therefore cannot start the candidate
API or app. Running the same migration image again is safe: Drizzle checks its
journal and applies only pending migrations.

Validate the non-secret manifest and its lifecycle invariants with:

```bash
pnpm deployment:compose:check
```

Run the disposable full-stack proof with:

```bash
pnpm deployment:compose:test
```

It uses a test-only Compose overlay with RAM-backed Postgres, unique project
names, loopback-only HTTP bindings, and disposable credentials. The command
starts the stack twice to prove a no-op repeat migration, checks all four image
revision labels, reaches the API through the app container's auth rewrite,
forces a terminal migration failure, proves the API stays stopped, and removes
only the resources it created. The test app uses the Compose-network API origin
`http://api:4101`; host health and cross-service probes keep their isolated
loopback bindings.
That cleanup includes the four run-scoped application images built for the
verification. The success receipt is deferred until both project teardown
commands succeed; a teardown failure returns the same redacted nonzero failure
receipt as another verification failure. The command rejects tracked or
untracked source changes before building so the image labels and JSON receipt
always identify the exact committed revision under test.

Use a Dokploy **Docker Compose** application, not a Swarm Stack, because the
repository topology uses `build` targets. Keep the Postgres external port
disabled; no database port is required for services on `dokploy-network`.

### Compose Runtime Environment

Set these common values on all three long-lived application services:

```txt
DEPLOYMENT_RUNTIME=self-hosted
NODE_ENV=production
NEXT_PUBLIC_API_URL=http://STAGING_HOST:4101
NEXT_PUBLIC_APP_URL=http://STAGING_HOST:4100
NEXT_PUBLIC_WEB_URL=http://STAGING_HOST:4102
```

Add the server-only values by target:

| Target | Additional required runtime values |
| ------ | ---------------------------------- |
| `migration` | `DATABASE_URL` |
| `app`  | `INGRESS_RATE_LIMIT_IDENTITY_SECRET` |
| `api`  | `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `INGRESS_RATE_LIMIT_IDENTITY_SECRET` |
| `web`  | none |

The app and API must receive the same
`INGRESS_RATE_LIMIT_IDENTITY_SECRET`. `BETTER_AUTH_URL` must equal
`NEXT_PUBLIC_API_URL`. The images already default `HOST=0.0.0.0` for the API,
`HOSTNAME=0.0.0.0` for Next.js, and the ports shown above; explicit Dokploy
values may repeat those defaults for operator visibility.

## Required API Services

The API deployment owns at least:

```txt
DATABASE_URL
BETTER_AUTH_SECRET
INGRESS_RATE_LIMIT_IDENTITY_SECRET
```

Use one dedicated Dokploy-managed staging database with persistent storage.
Pass its Internal Connection URL to the migration and API services. Do not
publish its port or adopt an existing standalone container. Generate the two
secrets independently with at least 32 random characters. The app and API must
share `INGRESS_RATE_LIMIT_IDENTITY_SECRET`; no browser-visible app receives it.

The API process edge owns the self-hosted client-IP boundary. It strips
forwarding and internal identity headers, uses the direct transport peer, and
falls back to one bounded `0.0.0.0` bucket when the peer is unavailable. Hono
and Better Auth receive only the normalized internal identity. The app does not
invent a browser identity in self-hosted mode; server-side app requests safely
share the app container's API peer bucket.

All configured app, API, and web URLs must use `http://` or `https://`.
Self-hosted HTTP is intentional for firewall-restricted staging: Better Auth
uses host-only non-`Secure` cookies for the static HTTP auth URL. API HSTS is
derived from `NEXT_PUBLIC_API_URL`, so configured HTTPS origins emit it and
configured HTTP origins do not; caller-supplied `x-forwarded-proto: https`
cannot change that decision. Invalid protocols fail environment validation.

## Provider Defaults

Self-hosting does not imply self-hosting every provider:

| Capability        | Initial staging behavior                                      |
| ----------------- | ------------------------------------------------------------- |
| Postgres          | one persistent Dokploy-managed database, internal network only |
| object storage    | no in-memory fallback; add S3-compatible storage when required |
| queues            | Vercel Queues disabled                                         |
| workflows         | disabled unless explicitly enabled and verified                |
| AI                | fake mode unless live credentials are intentionally provided   |
| email             | capture/testing only until a delivery provider is configured   |
| Stripe            | disabled unless the feature is under explicit staging test     |
| analytics/logging | optional; local structured logs remain acceptable initially    |

Do not create a new bucket per deployment. When durable object storage becomes
necessary, use one staging bucket with application-owned object prefixes and
metadata rather than preview-specific buckets.

## Deployment Lifecycle

For each `main` deployment:

1. Build immutable migration, app, API, and web images from the same Git
   revision.
2. Back up the staging database before a destructive or irreversible migration.
3. Run the repository migrations once against the staging database.
4. Start or replace the application services.
5. Require API health before declaring the revision usable.
6. Verify the app can load and reach the API through the configured origins.
7. Retain the prior working image long enough for a quick rollback.

Stopping or replacing an application revision must not delete the Postgres
volume. Optional tools should be stopped when not in use to return RAM to the
host.

## Trust Boundary And Non-Goals

The accepted boundary is the trusted LAN plus the configured VPN. Public
internet ingress, customer production traffic, automatic per-branch previews,
dynamic DNS, multi-region failover, and Vercel feature parity are out of scope.

Proxy-forwarding trust, database bootstrap, backup automation, and rollback
automation are follow-on implementation work. Keep each addition justified by
an observed staging need rather than treating self-hosting as a
platform-reimplementation project.
