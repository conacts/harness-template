# Machine Requirements

This document describes the expected local machine shape. The repo should make
missing requirements easy to diagnose, but it does not need to install global
tools automatically.

## Required Baseline

- Git
- Node.js 24.15.0 (selected with NVM from the tracked `.nvmrc`)
- Corepack with pnpm 10.33.4
- GitHub CLI (`gh`) authenticated for repository work
- The reviewed `basecamp/gh-signoff` GitHub CLI extension, installed explicitly
  with `pnpm signoff:setup` and verified with `pnpm signoff:setup --check`
- Skills CLI (`skills`) for restoring repo-pinned agent skills
- Docker or another reachable Postgres-compatible database host
- A modern browser for UI and auth verification
- A TCP listener inspector: `ss` from `iproute2` on Linux or the built-in
  `lsof` command on macOS. `Dockerfile.agent` installs both Linux tools.
- Portless is installed from this repo's dev dependency. `pnpm dev` leases an
  unprivileged proxy port per worktree from the range beginning at `1355`, so
  proxy startup must not use `sudo`. Default HTTP needs no certificate trust.
  An explicit HTTPS worktree may still require first-time local administrator
  approval; run `pnpm portless:proxy:start` from an interactive terminal when
  that approval is needed. Do not run `sudo portless`, grant the Node binary
  broad bind capabilities, or add passwordless sudo.

## Machine Baseline Image

`Dockerfile.agent` is a buildable description of the expected agent shell
toolchain. It is not the app runtime, not the primary local development path,
and not a replacement for the worktree harness.

Build it when you need to inspect or reproduce the baseline tools on a clean
Linux image:

```bash
docker build -f Dockerfile.agent -t harness-template-agent .
```

Run it with the repository mounted when a disposable shell is useful:

```bash
docker run --rm -it -v "$PWD:/workspace" -w /workspace harness-template-agent
```

The image pins Node.js 24.15.0, pnpm 10.33.4 through Corepack, Codex CLI
0.132.0, Skills CLI 1.5.19, and Vercel CLI 54.2.0. It also includes Git, GitHub
CLI, `psql`, and common native build tools.

The image intentionally does not start Postgres, portless, browsers, or
provider emulators. Use the normal host workflow for those:

```bash
pnpm bootstrap
pnpm db:setup
pnpm run doctor
pnpm signoff:setup --check
pnpm dev
```

The repository qualification contract also supports a stricter Linux agent
sandbox with no mounted `/proc`, no pathname Unix sockets, and only loopback
networking. TypeScript operator scripts use Node's `--import tsx` loader rather
than the tsx CLI daemon, lint/signoff use standard Oxlint plus workspace
TypeScript, and `pnpm runtime:smoke:isolated` skips only the impossible host-LAN
probe. Do not solve qualification by mounting `/proc`, adding `SYS_ADMIN`, or
weakening the agent sandbox.

`pnpm bootstrap` is the DB-free, idempotent clean-checkout boundary. It installs
frozen dependencies, restores pinned skills, prepares private root env, derives
worktree runtime state, and builds before the database-backed steps begin.

If you run repository commands from inside the container, point
`HARNESS_POSTGRES_URL` at a reachable local Postgres server. On Docker Desktop
that is usually `host.docker.internal`; on Linux it depends on the host network
configuration. Browser, certificate-trust, and worktree-specific Portless proxy workflows
are still expected to run on the host unless a specific task documents a
container-compatible path.

## Application Runtime Images

The root `Dockerfile` is separate from `Dockerfile.agent`. It builds the
production application artifacts and exposes named `api`, `app`, and `web`
targets for self-hosted staging. Each final image uses Node 24 on Debian
Bookworm, runs as the image's unprivileged `node` user, and contains only its
traced runtime output.

Build all three targets through the root command after exporting the stable
public staging origins:

```bash
export NEXT_PUBLIC_API_URL=http://STAGING_HOST:4101
export NEXT_PUBLIC_APP_URL=http://STAGING_HOST:4100
export NEXT_PUBLIC_WEB_URL=http://STAGING_HOST:4102
pnpm container:build
```

The Docker build uses the repository root as its context, prunes the workspace
to the three deployable applications, installs with the frozen lockfile, and
shares those dependency layers between targets. It does not replace the host
worktree harness or make containers the local development path.

See [`dokploy-staging.md`](./dokploy-staging.md) for target names, runtime
variables, ports, and Dokploy configuration.

## Expected Agent Tooling

- Codex CLI (`npm i -g @openai/codex`) or another coding agent that can run
  shell commands in the repo
- Skills CLI (`npm i -g skills`) when restoring `skills-lock.json` without
  `npx`
- agent-browser 0.33.2 for browser verification workflows. Do not install it
  into a version-scoped npm global directory or rely on a mise shim. Developer
  workstations, shared hosts, and automation hosts use the repository-owned
  `pnpm host-tools:provision` command from
  [`conacts/codex-server`](https://github.com/conacts/codex-server). From a
  checkout of that repository prepared with its tracked Node and pnpm versions,
  run:

  ```bash
  pnpm install --frozen-lockfile
  pnpm host-tools:provision
  ```

  This installs only user-scoped host tooling; it does not deploy or start
  codex-server or enable automation. The provisioner installs a checksummed
  native executable under the versioned
  `~/.local/share/codex-host-tools/agent-browser/` tree, maintains the stable
  `~/.local/bin/agent-browser` link, keeps `~/.local/bin` ahead of mise shims in
  login shells, and runs `agent-browser install` before its acceptance checks.
  The command supports macOS and Linux on arm64 and x64, including musl Linux.
  Run `pnpm host-tools:check` from that repository after a Node upgrade or
  reboot and after every automation deployment.
- Linear MCP server or equivalent Linear connector for product work
- GitHub MCP server or authenticated `gh` for issue, PR, and CI workflows
- Stripe CLI when working on payments, Stripe webhooks, or Stripe MCP-backed
  agent workflows

## Common Optional Tools

- Vercel CLI for deployment and env inspection
- PostHog CLI or PostHog MCP for analytics inspection, SQL queries, feature
  flags, and source-map uploads
- Resend CLI for email domain, API key, inbound email, and delivery diagnostics
- ngrok or another tunnel for public webhook callbacks
- Playwright browsers for automated browser verification

## Local Secrets

Secrets should live in ignored local env files or machine-level secret stores.
Agents should not paste secrets into docs, commits, prompts, or generated
runtime manifests.

The harness should prefer development defaults only for secrets that are safe to
fake locally, such as local-only signing secrets. Provider credentials should be
explicitly supplied by the operator or a trusted secret mechanism.
