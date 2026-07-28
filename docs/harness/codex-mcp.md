# Codex MCP Standard

Codex supports MCP servers in both the CLI and IDE extension. Codex normally
stores MCP configuration in `~/.codex/config.toml`, and trusted projects can
also provide project-scoped configuration in `.codex/config.toml`.

This repository tracks `.codex/config.toml`. That file is the durable,
secret-free project policy for repo MCP servers. It uses environment variable
names for local provider credentials and keeps optional provider servers
disabled by default.

Codex app local environment setup is separate from MCP server configuration.
The tracked `.codex/environments/environment.toml` points to
`.codex/setup-worktree.sh` so newly created Codex worktrees install
dependencies, restore repo skills, clone the ignored Effect source reference,
create the local Codex env placeholder,
prepare the private root `.env.local` through `pnpm harness bootstrap-env`, derive
`.harness/local/resolved.env`, and build before the thread starts.

Run this in each worktree that needs local provider environment variables for
repo-scoped MCP servers:

```bash
pnpm codex:setup
```

The setup command copies `.codex/.env.example` to `.codex/.env.local` only when
the local file is missing. Codex does not automatically load this env file. Use
the repo wrapper when Codex should inherit those local values:

```bash
pnpm codex:start
```

The setup command does not inject credentials or enable provider servers.
Pass Codex flags after `--` when a one-off run needs config overrides:

```bash
pnpm codex:start -- --config mcp_servers.postgres.enabled=true
```

## Current Servers

| Server         | Transport       | Default | Purpose                                                                |
| -------------- | --------------- | ------- | ---------------------------------------------------------------------- |
| `vercel`       | Streamable HTTP | off     | Vercel-hosted MCP server for project, deployment, and env workflows.   |
| `stripe`       | Streamable HTTP | off     | Stripe-hosted MCP server using `STRIPE_MCP_KEY` from the process env.  |
| `stripe_local` | STDIO           | off     | Local `@stripe/mcp` server using `STRIPE_SECRET_KEY` from the process. |
| `resend`       | STDIO           | off     | Local Resend MCP server using `RESEND_API_KEY` from the process.       |
| `postgres`     | STDIO           | off     | Local read-only Postgres MCP server for the worktree database.         |

Provider MCP servers are disabled by default. Enable them only after the
project is trusted, the Vercel project is linked, and the relevant provider
credentials are available locally.

## Worktrees

Ignored `.codex/.env.local` files do not carry over to sibling worktrees. This
is intentional: each worktree should opt in explicitly by running
`pnpm codex:setup`.

The tracked `.codex/config.toml` carries MCP server templates and safe defaults.
The ignored `.codex/.env.local` carries local provider credentials.

## Stripe MCP

Prefer the hosted Stripe MCP server for normal interactive agent work. It reads
`STRIPE_MCP_KEY` from the Codex process environment through
`bearer_token_env_var`.

After enabling the server, use `/mcp` in the Codex TUI to confirm the server is
active.

Use `stripe_local` only when a local STDIO server is required. It reads
`STRIPE_SECRET_KEY` from the Codex process environment. Add the key to
`.codex/.env.local`, then start Codex through the repo wrapper:

```bash
pnpm codex:start
```

Use the same pattern for Resend MCP: add `RESEND_API_KEY` to
`.codex/.env.local`, then start Codex through `pnpm codex:start`.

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
chooses the exact server/auth path. Add them to `.codex/config.toml` disabled by
default, prompt-gated, and without tokens in config.

When Linear is connected, use team key `HAR` for this repository unless the
issue explicitly belongs to another team. Read `docs/harness/linear.md` before
creating or triaging issues.

## Production Safety

Never pull production Vercel env into local worktrees and never connect MCP
servers to production databases. Local MCP usage should use harness-generated
local resources, provider sandboxes, or Vercel Development env values.

Do not commit enabled provider servers that require secrets unless the server is
safe for every trusted checkout of the template. Use `required = false` for
provider MCP servers so missing credentials do not block Codex startup.

Do not commit `.codex/.env.local`. Keep `.codex/.env.example` as placeholder
documentation only.

## Adding Servers

1. Prefer hosted OAuth MCP servers when the provider supports them.
2. Keep mutating provider tools behind `default_tools_approval_mode = "prompt"`.
3. Keep provider secrets in ignored env files or OAuth sessions, never in
   `.codex/config.toml` or `.codex/.env.example`.
4. Document the server purpose and auth flow in this file.
5. Add only servers that materially improve agent workflows in this repository.
