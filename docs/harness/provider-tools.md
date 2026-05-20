# Provider Tools

Prefer official CLIs or hosted MCP servers when a provider has them. Do not add
repo-level wrappers until there is a repeated workflow that benefits from a
stable abstraction.

| Provider      | Tooling                                           | Harness stance                                                                                                      |
| ------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| GitHub        | `gh` CLI and GitHub MCP                           | Required for repository, issue, PR, and CI work.                                                                    |
| Linear        | Official hosted MCP and GraphQL API               | Prefer MCP/API. There is no first-party general-purpose Linear CLI in the current docs.                             |
| Vercel        | `vercel` CLI                                      | Useful for env inspection, deployments, logs, project linking, and Vercel Blob commands.                            |
| Vercel Queues | `@vercel/queue` SDK and `vercel` CLI env tools    | Queue runtime is SDK/platform driven; use Vercel env tooling for optional local provider credentials.               |
| PostHog       | `@posthog/cli`, `@posthog/wizard`, and hosted MCP | CLI is useful for SQL queries and source-map uploads; MCP is better for agent analytics and feature-flag workflows. |
| Resend        | `resend` CLI                                      | Useful for domains, API keys, inbound email, logs, webhooks, and diagnostics.                                       |
| Better Auth   | `auth` CLI                                        | Useful for schema generation, secrets, initialization, and diagnostics.                                             |
| Drizzle       | `drizzle-kit` CLI                                 | Already used for schema generation, migrations, and Studio.                                                         |
| Stripe        | `stripe` CLI and Stripe MCP                       | CLI is expected for payments and webhook development; MCP is useful for agent-assisted Stripe account operations.   |
| Postgres      | `psql` and read-only Postgres MCP                 | `psql` is useful for direct inspection; Postgres MCP is local-worktree only for agent schema/query inspection.      |

Provider CLIs are not all equal. For agent workflows, prefer tools that can emit
JSON, accept env-based authentication, and avoid interactive prompts in CI or
headless shells.
