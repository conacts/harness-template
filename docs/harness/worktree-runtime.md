# Worktree Runtime Contract

The harness assumes shared infrastructure can exist, but every checkout must
derive unique logical resources from that checkout.

## Required Properties

- Deterministic: the same canonical checkout path resolves to the same workspace
  slug and resource lease until the operator retires or migrates it.
- Collision-resistant: long or similar names must be hashed where provider
  limits require it.
- Idempotent: running setup twice should update or confirm the same resources,
  not create duplicates.
- Inspectable: agents need a redacted manifest that shows what resources are in
  use.
- Isolated: sibling worktrees must not share mutable databases, browser state,
  cookie jars, queues, webhook inboxes, or local app service names by accident.
- Teardown-aware: resources should be reusable during active work and removable
  when a worktree is retired.

## Generated Files

Generated runtime files should live under `.harness/` and stay gitignored.

- `.harness/local/resolved.env`: merged local env for the current worktree.
- `.harness/workspace.env`: shell-readable workspace metadata.
- `.harness/workspace.json`: JSON manifest for agents and diagnostics.
- `.harness/private/worktree.seed`: random private identity used only to derive
  stable, purpose-separated local secrets.
- `.harness/private/resource-lease.json`: private durable pointer to the exact
  machine registry lease and direct ports owned by this checkout.
- `.harness/browser/`: browser profiles, cookie jars, or auth state as those
  workflows are introduced.

These paths are the current contract. They can change through an ADR, but
agents should not invent competing generated env locations.
`paths.stateDir` must remain a repository-relative strict descendant; values
that resolve to the repository root or escape it are rejected before private
directory permissions are applied.

Write-capable current-worktree database commands must compare the active
connection's host, port, and database name with the nearest
`.harness/local/resolved.env` inside the canonical current Git worktree root.
Discovery stops at that root and never falls through to an enclosing checkout.
A matching inherited `DATABASE_URL` and `HARNESS_DATABASE_NAME` pair is not
ownership proof because shell overrides may belong to a sibling worktree.

Harness-owned state directories are mode `0700`. Generated env, manifest, seed,
and Codex-local env files are mode `0600`. Setup repairs permissive modes on
rerun and replaces generated files through a same-directory temporary file plus
atomic rename, so readers never observe a partially written env bundle. The
private seed uses an atomic no-clobber create so concurrent context resolution
converges on one complete value. The resource lease is also written atomically
and must agree with the host-shared machine registry at
`/var/tmp/harness/resource-leases-v1.json` on Unix-like hosts (or the Windows
public runtime directory). This registry contains only worktree paths, resource
slugs, and direct-port claims; it is mode `0666` inside a mode `0777` directory
so all local OS accounts coordinate one lease transaction. Runtime setup
preserves the shared registry mode after acquiring a lease. Do not copy or
commit either private file; a different checkout must own different seed and
lease material.

Implicit workspace identities combine the checkout directory basename with an
eight-character hash of the canonical filesystem realpath. Project renames do
not change that identity, while same-named checkouts in different parent
directories remain distinct. An explicit `HARNESS_WORKSPACE` retains the
requested readable identity. Before deriving a database name, Portless service
name, browser profile, direct-port preference, or lease record, the harness
adds an eight-character hash of the current OS account. This isolates the
machine-wide resources of two users who request the same readable workspace on
a shared host without exposing their account names. The resource namespace is
not an operator input and `HARNESS_WORKSPACE` continues to expose the readable
identity. When that namespace would exceed one DNS-label limit, it preserves a
hash of the full workspace identity before appending the account hash, so
same-user long checkouts remain distinct.

API, app, web, email, Studio, Studio bridge, and Portless proxy ports are
leased in one machine-local transaction. Allocation starts from each workspace's stable
preferred port and probes the configured range in deterministic order while
skipping ports claimed by live worktrees or occupied by another local process.
A cross-process filesystem lock in the host-shared registry makes concurrent
setup atomic across OS accounts. Repeated setup returns the worktree's exact
persisted lease. Registry entries whose canonical checkout path no longer
exists are reclaimed only after all recorded ports stop listening; entries for
live checkouts are never silently stolen.
When a hardened runtime hides process start metadata, lock ownership falls back
to PID liveness. PID reuse can conservatively delay reclamation until the new
process exits, but it cannot make the harness steal a lock from a live process.
Malformed registries, foreign local lease records, identity changes, and port
range changes that exclude a persisted port fail before generated runtime state
is used.

Older checkouts created before the private seed contract rotate their
deterministically derived local auth and ingress secrets on the first harness
context resolution and runtime setup after upgrade. That one-time migration can
invalidate local sessions. Later runs reuse the persisted seed and keep the
derived secrets stable.

Older checkouts created before collision-safe identity and port leasing receive
a new implicit workspace slug and resource lease on first context resolution
after upgrade. This can change the local database name, service routes, browser
profile path, and direct ports; existing data is not copied automatically.
The OS-account resource namespace and host-shared registry are also part of the
lease identity, so existing checkouts require the same deliberate migration
after this upgrade. `HARNESS_WORKSPACE` remains unchanged for explicit values.
Preserve or migrate old local data deliberately before removing the former
resources.

Normal context resolution remains fail-closed when an existing lease disagrees
with a requested explicit identity or excludes a leased port. Stop the current
worktree services first (`pnpm dev:cleanup`; restore the prior
`HARNESS_WORKSPACE` or port ranges temporarily if needed), then run
`pnpm harness resources migrate`. Migration takes the same machine lock,
refuses identity collisions and listening incumbent ports, retires the old
private pointer before replacing the registry entry, rewrites the local
pointer, and regenerates runtime env/manifest files. Repeating the command is
idempotent. A relocated checkout may migrate its carried private lease only
when that lease exactly matches the machine registry, the recorded old root no
longer exists, and every incumbent port is inactive. Do not delete one lease
copy manually: a missing copy is treated as an interrupted write and repaired
from the surviving authoritative state.

The workspace manifest also records Git diagnostics. If the checkout is not a
Git repository yet, the harness deliberately uses the current working directory
as the repo root and marks the source as `cwd-fallback`. If the checkout is
detached, the harness records the branch status as `detached` instead of using
`HEAD` as a branch name. These fallbacks are diagnostics only; workspace slug
and resource derivation continue to come from the path or explicit
`HARNESS_WORKSPACE` override.

## Commands

- `pnpm bootstrap`: install dependencies and perform DB-free preparation.
- `pnpm harness bootstrap-env`: copy `.env.example` to a private root
  `.env.local` when it is absent and repair its mode when it already exists.
- `pnpm runtime:setup`: derive resources and write generated runtime files.
- `pnpm harness resources migrate`: deliberately replace this worktree's lease
  after an explicit identity or configured port range change, then rewrite
  generated runtime files and print a redacted JSON result.
- `pnpm db:setup`: create the current worktree database if missing and apply
  migrations against local Postgres.
- `pnpm run doctor`: emit redacted JSON for env, resource, Postgres
  connectivity, app, browser, and auth readiness.
- `pnpm runtime:smoke:loopback`: start the supported root development and
  production-style local paths in sequence, verify app/web canonical and direct
  health where applicable, prove their listeners reject a non-loopback
  interface, and require both process trees to release their ports.
- `pnpm runtime:smoke:isolated`: run the same start, readiness, listener, and
  teardown proof inside an explicitly isolated network namespace. It skips only
  the host-LAN reachability assertion because that namespace has no LAN
  interface; the ordinary loopback smoke retains that assertion.
- `pnpm dev:smoke`: verify the already-running development services for the
  current worktree without starting, stopping, or cleaning up that process. In
  an HTTPS-opted-in worktree it waits briefly for the worktree-local Portless CA
  before readiness probes, so a concurrent `pnpm dev` cannot race certificate
  setup. Default HTTP worktrees skip the CA wait entirely.
- `pnpm dev:cleanup`: stop current-worktree portless service processes after an
  interrupted dev session.
- `pnpm harness portless service <service> -- <command>`: launch one
  harness-owned development service with serialized Portless registration.
  Root and package scripts own this internal operator boundary; normal
  development should use `pnpm dev`, `pnpm dev:all`, or their unsupervised
  `dev:services` variants.
- `pnpm logs`: print recent structured evlog events from `.evlog/logs`.
- `pnpm logs:errors`: print recent error-like structured evlog events from
  `.evlog/logs`.
- `pnpm repo:health`: print the current repository surface and the latest local
  worktree checkout and setup timings.
- `pnpm repo:health:benchmark`: create and remove a temporary detached
  worktree, record the Git checkout duration, and print where the local result
  was stored.
- `pnpm start`: build, then start the API, product app, and marketing web app
  on stable leased direct ports without portless or Studio.
- `pnpm ci:pr`: run the fast source-owned check list while iterating.
- `pnpm signoff:ci`: after committing and pushing a PR branch, run the
  canonical gate and publish status for the exact SHA.
- `pnpm verify`: run database setup plus the heavier local handoff path.
- `pnpm verify:full`: run `pnpm verify` plus API e2e tests.

`pnpm runtime:setup` and `pnpm runtime:doctor` are explicit harness-owned
commands. Agent-facing docs should prefer `pnpm runtime:setup` and
`pnpm run doctor`. Use `pnpm runtime:setup`, not `pnpm setup`, because
`pnpm setup` is pnpm's own setup command. Use `pnpm run doctor`, not
`pnpm doctor`, because `pnpm doctor` is pnpm's own diagnostic command and does
not invoke this repo's script. Use `pnpm --silent run doctor` when an agent
needs raw JSON without pnpm script headers.
`pnpm ready` remains an alias for the heavier `pnpm verify` gate.

`pnpm dev` intentionally does not run setup. The setup step is explicit so
agents can inspect or repair the runtime contract before starting services.

## Codex App Worktree Setup

Codex app local environment configuration lives in the tracked
`.codex/environments/environment.toml`. Codex runs its setup script
automatically when it creates a new worktree at the start of a worktree-backed
thread.

The tracked setup points to `.codex/setup-worktree.sh`. The script reads the
exact Node.js version from the tracked `.nvmrc` (currently 24.15.0). When the
ambient Codex process selected another Node version, it preserves an
already-working pnpm executable matching the
`packageManager` version pinned in `package.json` before using an installed
NVM runtime for that exact Node version, because NVM changes command resolution. An ambient pnpm
that cannot report the pinned version is not preserved; setup re-resolves and
validates pnpm after selecting that runtime instead. If no matching pnpm exists
before or after Node selection, or the pinned Node version is unavailable, setup fails with an
actionable error before modifying the checkout. It then runs the
worktree-creation path for this repository:

1. `pnpm install --frozen-lockfile`
2. `pnpm skills:install`
3. validate the Effect source reference or replace an interrupted checkout with
   a complete clone in ignored `.repos/effect`
4. `pnpm codex:setup`
5. `pnpm harness bootstrap-env`
6. `pnpm runtime:setup`
7. `pnpm build`

The root `engines.node` contract is enforced during pnpm installation. This
keeps a prepared checkout aligned with the Codex setup runtime without requiring
an online runtime download during offline installation workflows.

The setup script records its total duration and the duration of each phase in
`.harness/logs/worktree-setup.jsonl`. The record contains only timestamps, Git
identity, status, and durations; it does not contain environment values or
command output. Failed setup attempts record the phase that was running when
the script exited. These local JSONL logs are gitignored and remain specific to
the worktree that produced them.

## Repository Health Timing

Use `pnpm repo:health:benchmark` when changing repository shape or checkout
inputs. It measures the raw `git worktree add` checkout separately from Codex's
setup script and stores the result in
`.harness/logs/worktree-benchmark.jsonl`. This distinction makes regressions
actionable: tracked-file growth affects checkout time, while dependency
installation, skill restoration, runtime setup, and builds appear in the setup
phase timings.

`pnpm repo:health` reports:

- workspace, locked-skill, skill-source, tracked-file, and tracked-byte counts;
- the latest explicit Git worktree checkout benchmark, including its age and
  commit;
- the latest automatic Codex worktree setup total and phase breakdown; and
- the latest local exact-head signoff total, status, commit, age, and phase
  breakdown from `.harness/logs/signoff-timing.jsonl`; and
- the latest executed or cached generator-proof outcome from
  `.harness/logs/generator-proof-timing.jsonl`.

The pre-push hook prints this cached summary as advisory output. It does not run
the benchmark or setup, does not publish telemetry, and does not replace
`pnpm signoff:ci`. Missing or stale local timing records are reported without
blocking the push.

The script intentionally stops before `pnpm db:setup`. Database provisioning
requires a reachable local Postgres host and should stay an explicit operator
step for DB-dependent checks, `pnpm verify`, or local debugging. Exporting
variables inside the setup script does not persist for later commands; use
the root `.env.local` bootstrap file plus `pnpm runtime:setup` to write
`.harness/local/resolved.env`, then use `pnpm harness exec` or root scripts
that already wrap it when commands need the resolved worktree environment.

`pnpm run doctor` is the first place to look when a worktree behaves strangely. It
should fail loudly for missing or stale generated runtime files, invalid
resolved env, unavailable required local tools, and unreachable Postgres or
pending Drizzle migrations. Direct API, app, web, email, Studio ports, portless proxy
state, current-worktree portless registrations, and canonical service URL
reachability are reported as diagnostics so an agent can tell whether services
are already listening without requiring dev servers to be running.
When Postgres is unreachable, the doctor report includes a machine-readable
`postgres.recommendedFix` array that points operators toward Docker/local
Postgres, alternate local ports, and root `.env.local` `HARNESS_POSTGRES_URL`
overrides.

`pnpm dev` starts one root lifecycle supervisor, which launches
`pnpm dev:services`. The lower-level service command starts the API, product
app, and marketing web app through portless. React Email preview and Studio are
excluded from the default because each adds a separate development process and
watcher surface. Use `pnpm dev:all` for the supervised full stack or
`pnpm dev:services:all` without the lifecycle wrapper. The package service
scripts own all portless registrations. The root supervisor runs worktree
cleanup before launch and again when the service process tree exits.
Use `pnpm portless:list` to inspect the current worktree's Portless routes.
The picker, route registry, registration lock, proxy state, and any HTTPS
certificate material all live under `.harness/portless` for the current
worktree and are never shared with sibling worktrees or another OS account.
Local dev commands enable the evlog filesystem drain and write structured
events to the repository root `.evlog/logs` directory for agent analysis.
`pnpm dev:direct` starts the same lightweight services on stable leased direct
loopback ports for fallback diagnostics. `pnpm dev:direct:all` adds React Email
and Studio.

Package-level `dev` scripts are intentionally service runners. The root is the
only place that owns the lifecycle supervisor so Turbo does not start multiple
supervisors in parallel.

Next.js telemetry is disabled in the product app and marketing web development
scripts. This avoids detached telemetry flush processes surviving an
interrupted local session and accumulating memory across repeated restarts.
Product analytics and application observability remain separate concerns and
are not disabled by this local process-lifecycle setting.

The local app and web development scripts explicitly use Turbopack. A previous
short-lived readiness-probe interaction caused PostCSS evaluator child
processes to fan out without a useful bound. The root lifecycle supervisor now
monitors its entire descendant process tree once per second and terminates the
worktree at 8 GiB RSS or 32 PostCSS workers before running current-worktree
cleanup. The limits can be changed with `HARNESS_DEV_MAX_RSS_MB` and
`HARNESS_DEV_MAX_POSTCSS_WORKERS` for intentional diagnostics; normal local
development should retain the defaults.

`pnpm start` is intentionally separate from the dev contract. It starts built
artifacts for the API, product app, and marketing web app on direct loopback
ports, so it should be used for production-style local checks instead of
browser, auth, cookie, or portless-routing workflows.
The app and web local Next.js commands bind explicitly to `127.0.0.1`. Their
process wrappers preserve an operator-supplied `PORT` and use the generated
`HARNESS_*_PORT` only as the local fallback. Self-hosted app and web containers
do not use these local CLI commands; their standalone servers retain
`HOSTNAME=0.0.0.0` for container ingress.

## Package Boundary

All harness logic lives in `packages/harness`. The package owns:

- workspace slug derivation
- resource naming
- generated env and manifest files
- doctor reports
- future browser profile and cookie-state helpers

Avoid splitting this into many packages until there is repeated complexity that
cannot be kept clear inside this package.

## Resource Model

The harness supports an existing Postgres host and derives:

- workspace slug
- database name
- `DATABASE_URL`
- API service name
- API URL
- API direct URL
- product app service name
- product app URL
- product app direct URL
- marketing web service name
- marketing web URL
- marketing web direct URL
- email service name
- email URL
- email direct URL
- Studio service name
- Studio URL
- Studio direct URL
- Studio Drizzle URL
- Studio bridge direct URL

The canonical service names are service-first subdomains:

- `app.<workspace>.localhost`
- `web.<workspace>.localhost`
- `api.<workspace>.localhost`
- `email.<workspace>.localhost`
- `studio.<workspace>.localhost`

The canonical URLs are Portless URLs on a worktree-specific leased proxy port;
they do not expose each application's direct port. HTTP is the default. For example,
`HARNESS_APP_URL` resolves to
`http://app.<workspace>.localhost:<portless-proxy-port>`, while
`HARNESS_WEB_URL` resolves to
`http://web.<workspace>.localhost:<portless-proxy-port>`. Direct URLs such as
`HARNESS_APP_DIRECT_URL=http://127.0.0.1:<port>` are stable leased fallback
targets for direct runs, smoke tests, and diagnostics. Browser, auth, cookie,
and agent workflows should prefer the canonical portless URLs.

Drizzle Studio is different from the app services: `HARNESS_STUDIO_URL` points
at the portless launcher URL, which redirects to `HARNESS_STUDIO_DRIZZLE_URL`.
The hosted Drizzle UI then talks to the isolated local bridge at
`HARNESS_STUDIO_BRIDGE_DIRECT_URL`. The bridge root route returning `404 Not
Found` is expected and should not be treated as a missing portless registration.

Provider-backed local services should follow
[`provider-services.md`](./provider-services.md) so local process ownership,
package boundaries, generated env, and portless routes stay consistent as new
services are added.

The root `pnpm dev` path starts the Portless proxy on an unprivileged,
worktree-specific port. `portless.protocol` is one global `"http" | "https"`
setting and defaults to `"http"`; service-level schemes are not configurable.
`portless.proxyPort` and `portless.portRange` define the leased proxy range, and
`HARNESS_PORTLESS_PROXY_PORT` carries the durable selected port into every
Portless command. The harness also generates and reasserts
`PORTLESS_HTTPS=0|1`, so persisted Portless daemon state cannot override the
selected protocol. `PORTLESS_STATE_DIR` points Portless at that worktree's
private `.harness/portless` state. The default range begins at port `1355` and
avoids `sudo`. HTTPS opt-in retains the CA-readiness and first-time trust flow;
HTTP creates no certificate dependency. Browser profiles are stored below
`.harness/browser/<protocol>/<workspace>` so a scheme change cannot reuse
scheme-sensitive cookies or origin state.

Each package `dev:services` command launches through
`pnpm harness portless service`. The harness serializes the short registration
phase across concurrent Turbo tasks, waits until the route registry names the
new Portless owner, and then releases the registration lock while the service
continues to run. This prevents sibling route writes from overwriting one
another without making the harness restart its per-worktree Portless proxy.
The underlying registration retains `portless --force`, so a second `pnpm dev`
in the same worktree reclaims the same API, app, web, email, and Studio routes
instead of failing on stale route ownership. Sibling worktrees still get
different route names from their workspace slug.

## Process Lifecycle

`pnpm dev` has one root lifecycle supervisor around the service command. It
starts the command in an isolated process group, forwards `SIGINT`, `SIGTERM`,
and `SIGHUP`, waits for the process tree to finish, and then runs
`harness cleanup-dev` before it exits. This final cleanup is required for
monorepo siblings such as API and web. A repeated signal force-kills the service
process group, while final current-worktree cleanup still runs.

Interrupted-session cleanup sends a process-group signal only when the group
leader is proven to be the current repository's supervisor. Linux uses exact
NUL-delimited argv; macOS uses a private, mode-specific ownership record held
open by the isolated group leader. The record contains only that leader's PID,
allowing cleanup to revalidate and stop the supervisor group even when Portless
places a matched listener in a nested process group. A stale, malformed, reused,
or unverifiable record is ignored, and cleanup falls back to the already guarded
leaf-process path. Display-command substring matching is not an ownership proof.

Service scripts should use `exec` when they introduce a shell wrapper so
termination signals have a direct path to the long-running process. Root dev
scripts must not install shell signal traps around Turbo; lifecycle handling
belongs in `scripts/dev-supervisor.mjs`. The root supervisor runs cleanup as a
startup preflight before launching the service command.

If a dev session exits poorly, verify that no repo-owned `next`, `tsx`,
`drizzle-kit`, or `turbo dev` processes remain before starting the next session.
Run `pnpm dev:cleanup` to stop the current worktree's Portless service
processes. Its isolated proxy state remains available for the next local run.

Future resource classes should use the same pattern:

- queue or topic names
- object storage bucket or prefix
- observability stream labels
- browser profile directories
- cookie and auth-state stores
- third-party sandbox tenants or emulated services

## Environment Merge Order

The exact loader can evolve, but the contract should stay predictable:

1. shared machine or team snapshot, if present
2. repo-local `.env.local`, if present
3. worktree-derived values
4. explicit shell environment overrides

The final resolved output must be redacted in logs and diagnostics.

`pnpm harness exec` also carries the resolved workspace identity source across
repository-owned child commands. Its internal `HARNESS_INTERNAL_WORKSPACE_SOURCE`
value preserves an implicit canonical-path lease when the generated
`HARNESS_WORKSPACE` is re-exported. The marker is accepted as implicit only when
that workspace value still equals the checkout's canonical implicit slug; a
changed value remains an explicit operator request and continues to require a
deliberate resource migration. Operator shells should not set the internal
marker directly.

`pnpm runtime:setup` should warn when no root `.env.local` was loaded and the
harness is using its built-in `HARNESS_POSTGRES_URL` fallback. The warning is
advisory only: machines may run Postgres on different local ports, and the
harness should ask the operator to set the correct URL rather than probing or
silently switching ports.

## Lessons From `../coldets-v2`

Useful patterns to generalize:

- derive a slug from the checkout path, with an explicit override when needed
- build database names from a prefix plus slug, with hashing for length limits
- split DB-free `bootstrap` from DB-owning runtime setup
- write generated env files instead of asking agents to hand-assemble env
- expose one JSON doctor command
- route local apps through stable per-worktree hostnames

Things to improve before porting:

- keep the template domain-neutral
- avoid legacy compatibility mirrors unless a consumer exists
- model resources as typed capabilities instead of one app-specific env bundle
- design browser/cookie isolation from the beginning
