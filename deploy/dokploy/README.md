# Dokploy staging stack

This directory is the Git-owned application topology for the LAN/VPN staging
deployment. Dokploy builds four targets from one Git revision:

- `migration` checks Drizzle's migration journal and applies pending migrations;
- `api` starts only after `migration` exits successfully;
- `app` starts only after the API is healthy; and
- `web` starts independently.

Postgres is not a service in this Compose file. Create it with Dokploy's
database resource so Dokploy owns its persistent storage, credentials, backups,
and lifecycle independently from application replacements.

## One-time Dokploy setup

1. Create a Dokploy-managed PostgreSQL 16 database on `dokploy-network`.
2. Keep its external port disabled. Copy its **Internal Connection URL** into
   the Compose environment as `DATABASE_URL`.
3. Create a Dokploy **Docker Compose** application from this repository. Do not
   select Swarm Stack because this topology builds repository Docker targets.
4. Set the Compose path to `deploy/dokploy/compose.yml`.
5. Copy the keys from `.env.example` into Dokploy's environment editor and
   replace every example. `STAGING_BIND_ADDRESS` must be a trusted LAN or VPN
   interface on the host, not `0.0.0.0`.
6. Set `OCI_REVISION` to the full deployed Git SHA. Use that same revision for
   every image.
7. Deploy manually and require the migration job to finish, the API to become
   healthy, and all three HTTP services to answer on their assigned origins.

Dokploy writes environment-editor values to its deployment `.env`; the Compose
file references each value explicitly. Secrets remain in Dokploy and are never
Docker build arguments.

## Repository validation

Validate the manifest and its static lifecycle contract without using real
secrets:

```bash
pnpm deployment:compose:check
```

Exercise the complete stack against a disposable, RAM-backed Postgres
container:

```bash
pnpm deployment:compose:test
```

That verification builds all four repository images, starts the stack twice,
checks the second no-op migration, verifies all health endpoints and OCI
revision labels, reaches the API through the app container's auth rewrite, then
forces a migration failure and proves the API does not start. The app keeps a
Compose-network API origin while host probes retain verifier-owned loopback
ports. It uses unique Compose project names and removes those disposable
projects plus their four run-scoped application images when it finishes.
It refuses tracked or untracked source changes before building so every image
and receipt identifies the exact committed revision it exercised.

The command ends with a JSON receipt on both success and failure. Failure
receipts use the stable `compose-verification-failed` code, omit command
diagnostics that may contain credentials, and retain a nonzero exit status.
A success receipt is emitted only after both disposable projects and every
successfully built run-scoped image are removed; failed cleanup uses the same
redacted nonzero failure contract.

Build just the migration image:

```bash
export OCI_REVISION="$(git rev-parse HEAD)"
pnpm container:build:migration
```

The migration command is idempotent:

```bash
docker run --rm \
  --network dokploy-network \
  --env DATABASE_URL \
  harness-template-migration:local
```

Running it again checks the same migration journal and exits successfully when
there is nothing new to apply. Do not pass a host-published database URL.

## Update and failure behavior

For an update, select one Git SHA, update `OCI_REVISION`, and redeploy the
Compose application. A build or migration failure prevents the API and app from
starting for that revision. Inspect the one-shot `migration` service logs
without printing its environment.

Stopping or replacing this Compose application does not delete the separately
managed Postgres resource. Never use application cleanup as database cleanup,
and never remove the database volume while recovering a failed deployment.

Application images can be rebuilt from a prior Git SHA. Database migrations are
forward-only: back up the managed database before an irreversible migration and
prefer backward-compatible schema changes so the prior application revision can
run during recovery.
