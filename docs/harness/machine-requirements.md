# Machine Requirements

This document describes the expected local machine shape. The repo should make
missing requirements easy to diagnose, but it does not need to install global
tools automatically.

## Required Baseline

- Git
- Node.js 24.x
- Corepack with pnpm 10.33.4
- GitHub CLI (`gh`) authenticated for repository work
- The reviewed `basecamp/gh-signoff` GitHub CLI extension, installed explicitly
  with `pnpm signoff:setup` and verified with `pnpm signoff:setup --check`
- Skills CLI (`skills`) for restoring repo-pinned agent skills
- Docker or another reachable Postgres-compatible database host
- A modern browser for UI and auth verification
- Portless can be installed from this repo's dev dependency, but `pnpm dev`
  expects its HTTPS proxy on port `443`. First-time setup may require local
  administrator approval for the trust store or privileged port binding.
  Run `pnpm portless:proxy:start` from an interactive terminal if a headless
  agent shell cannot answer the sudo prompt.
  Invoke that command as the normal workspace user. Portless may elevate only
  its proxy child to bind TCP 443 while retaining the user's `.portless` route
  state. Do not run `sudo portless` directly, grant the Node binary broad bind
  capabilities, or add broad passwordless sudo; those approaches widen the
  privilege boundary and can split proxy state from route registration.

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

The image intentionally does not start Postgres, portless, d3k, browsers, or
provider emulators. Use the normal host workflow for those:

```bash
pnpm runtime:setup
pnpm skills:install
pnpm db:setup
pnpm run doctor
pnpm signoff:setup --check
pnpm dev
```

If you run repository commands from inside the container, point
`HARNESS_POSTGRES_URL` at a reachable local Postgres server. On Docker Desktop
that is usually `host.docker.internal`; on Linux it depends on the host network
configuration. Browser, certificate-trust, and portless port `443` workflows
are still expected to run on the host unless a specific task documents a
container-compatible path.

## Expected Agent Tooling

- Codex CLI (`npm i -g @openai/codex`) or another coding agent that can run
  shell commands in the repo
- Skills CLI (`npm i -g skills`) when restoring `skills-lock.json` without
  `npx`
- agent-browser (`brew install agent-browser`) for d3k crawl and browser
  verification workflows
- Linear MCP server or equivalent Linear connector for product work
- GitHub MCP server or authenticated `gh` for issue, PR, and CI workflows
- Stripe CLI when working on payments, Stripe webhooks, or Stripe MCP-backed
  agent workflows

## Common Optional Tools

- dev3000/d3k for unified local server, browser, network, and screenshot
  telemetry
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
