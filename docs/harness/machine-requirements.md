# Machine Requirements

This document describes the expected local machine shape. The repo should make
missing requirements easy to diagnose, but it does not need to install global
tools automatically.

## Required Baseline

- Git
- Node.js 24.x
- Corepack with pnpm 10.33.4
- GitHub CLI (`gh`) authenticated for repository work
- Docker or another reachable Postgres-compatible database host
- A modern browser for UI and auth verification
- Portless can be installed from this repo's dev dependency, but `pnpm dev`
  expects its HTTPS proxy on port `443`. First-time setup may require local
  administrator approval for the trust store or privileged port binding.
  Run `pnpm portless:proxy:start` from an interactive terminal if a headless
  agent shell cannot answer the sudo prompt.

## Expected Agent Tooling

- Codex CLI (`npm i -g @openai/codex`) or another coding agent that can run
  shell commands in the repo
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
