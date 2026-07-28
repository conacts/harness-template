# Worktree Runtime Contract

The harness assumes shared infrastructure can exist, but every checkout must
derive unique logical resources from that checkout.

## Required Properties

- Deterministic: the same checkout resolves to the same workspace slug until the
  operator overrides it.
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
- `.harness/browser/`: browser profiles, cookie jars, or auth state as those
  workflows are introduced.

These paths are the current contract. They can change through an ADR, but
agents should not invent competing generated env locations.

The workspace manifest also records Git diagnostics. If the checkout is not a
Git repository yet, the harness deliberately uses the current working directory
as the repo root and marks the source as `cwd-fallback`. If the checkout is
detached, the harness records the branch status as `detached` instead of using
`HEAD` as a branch name. These fallbacks are diagnostics only; workspace slug
and resource derivation continue to come from the path or explicit
`HARNESS_WORKSPACE` override.

## Commands

- `pnpm bootstrap`: install dependencies and perform DB-free preparation.
- `pnpm runtime:setup`: derive resources and write generated runtime files.
- `pnpm db:setup`: create the current worktree database if missing and apply
  migrations against local Postgres.
- `pnpm run doctor`: emit redacted JSON for env, resource, Postgres
  connectivity, app, browser, and auth readiness.
- `pnpm runtime:smoke:loopback`: start the supported root development and
  production-style local paths in sequence, verify app/web canonical and direct
  health where applicable, prove their listeners reject a non-loopback
  interface, and require both process trees to release their ports.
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
  on deterministic direct ports without portless or Studio.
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
5. copy root `.env.example` to `.env.local` when the local file is missing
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
- the latest automatic Codex worktree setup total and phase breakdown.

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
Open `https://localhost:1355/` manually when you want portless' built-in app picker.
The picker is global to the local portless proxy, so it can show active apps
from sibling worktrees as well as the current one.
Local dev commands enable the evlog filesystem drain and write structured
events to the repository root `.evlog/logs` directory for agent analysis.
`pnpm dev:direct` starts the same lightweight services on deterministic direct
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

The canonical URLs are portless URLs on the shared HTTPS proxy port `1355`; they
do not expose each application's direct port. For example, `HARNESS_APP_URL`
resolves to `https://app.<workspace>.localhost:1355`, while `HARNESS_WEB_URL`
resolves to `https://web.<workspace>.localhost:1355`. Direct URLs such as
`HARNESS_APP_DIRECT_URL=http://127.0.0.1:<port>` are deterministic fallback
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

The root `pnpm dev` path starts the portless proxy with HTTPS on unprivileged
port `1355`. `portless.proxyPort` in `harness.config.ts` is the source of truth
for both generated canonical URLs and proxy startup through
`HARNESS_PORTLESS_PROXY_PORT`; changing one without the other should fail the
workspace contract. Port `1355` avoids elevating portless through `sudo` while
retaining local TLS and named routes. Certificate trust may still require an
explicit first-time operator approval.

Each package `dev:services` command launches through
`pnpm harness portless service`. The harness serializes the short registration
phase across concurrent Turbo tasks, waits until the route registry names the
new Portless owner, and then releases the registration lock while the service
continues to run. This prevents sibling route writes from overwriting one
another without making the harness own or restart the shared Portless proxy.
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

Service scripts should use `exec` when they introduce a shell wrapper so
termination signals have a direct path to the long-running process. Root dev
scripts must not install shell signal traps around Turbo; lifecycle handling
belongs in `scripts/dev-supervisor.mjs`. The root supervisor runs cleanup as a
startup preflight before launching the service command.

If a dev session exits poorly, verify that no repo-owned `next`, `tsx`,
`drizzle-kit`, or `turbo dev` processes remain before starting the next session.
Run `pnpm dev:cleanup` to stop the current worktree's portless service
processes without stopping the shared portless proxy.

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
