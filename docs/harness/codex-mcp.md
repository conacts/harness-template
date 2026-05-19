# Codex MCP Standard

Codex supports MCP servers in both the CLI and IDE extension. Codex normally
stores MCP configuration in `~/.codex/config.toml`, but trusted projects can
also provide project-scoped configuration in `.codex/config.toml`.

This repository tracks `.codex.example/config.toml` and ignores `.codex/`.
Run this in each worktree that needs repo-scoped MCP configuration:

```bash
pnpm codex:setup
```

The setup command copies `.codex.example/config.toml` to
`.codex/config.toml` only when the local file is missing. It does not inject
credentials or enable provider servers.

## Current Servers

| Server         | Transport       | Default | Purpose                                                                |
| -------------- | --------------- | ------- | ---------------------------------------------------------------------- |
| `vercel`       | Streamable HTTP | off     | Vercel-hosted MCP server for project, deployment, and env workflows.   |
| `stripe`       | Streamable HTTP | off     | Stripe-hosted MCP server using OAuth through `codex mcp login stripe`. |
| `stripe_local` | STDIO           | off     | Local `@stripe/mcp` server using `STRIPE_SECRET_KEY` from the process. |
| `resend`       | STDIO           | off     | Local Resend MCP server using `RESEND_API_KEY` from the process.       |
| `postgres`     | STDIO           | off     | Local read-only Postgres MCP server for the worktree database.         |

Provider MCP servers are disabled by default. Enable them only after the
project is trusted, the Vercel project is linked, and the relevant provider
credentials are available locally.

## Worktrees

Ignored `.codex/config.toml` files do not carry over to sibling worktrees. This
is intentional: each worktree should opt in explicitly by running
`pnpm codex:setup`.

The tracked `.codex.example/config.toml` carries MCP server templates. The
ignored `.codex/config.toml` carries local enablement choices.

## Stripe MCP

Prefer the hosted Stripe MCP server with OAuth for normal interactive agent
work. Enable the server in `.codex/config.toml` with a local ignored edit or a
machine-local global override, then authenticate:

```bash
codex mcp login stripe
```

After enabling the server in `.codex/config.toml`, use `/mcp` in the Codex TUI
to confirm the server is active.

Use `stripe_local` only when a local STDIO server is required. It reads
`STRIPE_SECRET_KEY` from the Codex process environment, so source an ignored env
file for the app whose Vercel project owns the Stripe integration:

```bash
pnpm vercel:env:pull:api
set -a
. ./apps/api/.env.local
set +a
codex
```

Use the same pattern for Resend MCP: source the app-local env file that contains
`RESEND_API_KEY` before starting Codex.

## Postgres MCP

Postgres MCP is local-worktree only. The example config uses:

```toml
[mcp_servers.postgres]
command = "pnpm"
args = ["harness", "mcp", "postgres"]
enabled = false
```

`pnpm harness mcp postgres` reads the current worktree's
`.harness/local/resolved.env`, extracts `DATABASE_URL`, verifies that the host
is local, and then starts `@modelcontextprotocol/server-postgres`. The Postgres
MCP server is read-only, but the harness still refuses remote database hosts.

## GitHub and Linear

GitHub and Linear MCP servers belong in this standard once the organization
chooses the exact server/auth path. Add them to `.codex.example/config.toml`
disabled by default, prompt-gated, and without tokens in config.

## Production Safety

Never pull production Vercel env into local worktrees and never connect MCP
servers to production databases. Local MCP usage should use harness-generated
local resources, provider sandboxes, or Vercel Development env values.

Do not commit enabled provider servers that require secrets unless the server is
safe for every trusted checkout of the template. Use `required = false` for
provider MCP servers so missing credentials do not block Codex startup.

## Adding Servers

1. Prefer hosted OAuth MCP servers when the provider supports them.
2. Keep mutating provider tools behind `default_tools_approval_mode = "prompt"`.
3. Keep provider secrets in ignored env files or OAuth sessions, never in
   `.codex.example/config.toml` or `.codex/config.toml`.
4. Document the server purpose and auth flow in this file.
5. Add only servers that materially improve agent workflows in this repository.
