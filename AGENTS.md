# Agent Map

This repository is a TypeScript harness template for agent-built applications.
Keep this root map short; durable detail belongs in linked repository docs.

## Start Here

1. [README](README.md) for repository shape and commands.
2. [Fresh developer setup](docs/harness/fresh-developer-setup.md) for a new
   checkout.
3. [Harness vision](docs/harness/vision.md) for product direction.
4. [Harness quality](docs/harness/harness-quality.md) for the agent-readiness
   standard.
5. [Architecture](docs/harness/architecture.md) for package ownership, typed
   boundaries, and generators.
6. [Testing](docs/harness/testing.md) for verification layers and test
   conventions.
7. [Threat model](docs/harness/threat-model.md) before security-sensitive work.
8. [Deployment support policy](docs/harness/deployment-support-policy.md) before
   adding or expanding a deployment target.
9. [Linear workflow](docs/harness/linear.md) before triage or implementation.
10. [Durable handoffs](docs/automation/durable-handoffs.md) before implementation,
   publication, or unattended handoff work.
11. [Change routing and operating contract](docs/harness/agent-guidance.md) for
   the detailed change-type reading matrix and complete repository-wide rules.

## Core Safety And Publication Rules

- Linear team `HAR` is the live source of truth for scope, order, readiness,
  blockers, ownership, and completion. Repository docs own durable contracts.
- Before implementation, fetch remote refs and resume matching durable work.
  Never modify a dirty, active, or ambiguously owned sibling worktree.
- Unless the user explicitly requests local-only or no publication, commit and
  push each coherent validated change to its owned branch, verify the remote
  SHA, and run exact-head `pnpm signoff:ci` before a ready handoff.
- Keep every worktree's mutable resources isolated. Never pull production
  environment variables into local worktrees or connect MCP servers to
  production databases. Fail loudly instead of falling back to shared state.
- Use harness-generated canonical URLs and repository-owned setup, database,
  verification, and cleanup commands. Direct loopback URLs are diagnostic
  fallbacks, not the application contract.
- Directory-local `AGENTS.md` files add rules for their subtree. Read the
  nearest one before editing files under that directory.
- Use `pnpm` and Turbo for workspace commands. Follow the linked operating
  contract for change-specific docs, checks, generators, and package rules.

## When Adding Harness Behavior

- Define the operator command first and make it idempotent.
- Emit machine-readable diagnostics, redact secrets, and preserve worktree
  resource isolation.
- Add focused deterministic tests and update the owning harness document in the
  same change.
