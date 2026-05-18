# Harness Vision

This repository is the foundation for applications that agents can build,
verify, and maintain with minimal human babysitting.

## Core Concept

Each git worktree gets its own application resources. Agents can then work in
parallel without colliding on mutable state such as databases, app URLs,
webhook endpoints, browser sessions, cookies, queues, or observability streams.

The harness should make the right path obvious:

1. Clone or create a worktree.
2. Run one setup command.
3. Receive deterministic resource names and local env files.
4. Start the app.
5. Run tests and browser checks against that worktree's resources.
6. Tear down or reuse the resources intentionally.

## Design Principles

- Agent legibility first: the repo should explain itself through short maps,
  focused docs, typed APIs, tests, and diagnostics.
- Isolation by default: no command should silently point two worktrees at the
  same mutable resource.
- Deterministic derivation: resource names should be based on a stable workspace
  slug with collision handling.
- DB-free bootstrap: dependency installation and static build preparation should
  not require a database.
- Explicit runtime setup: resource creation belongs in a separate command.
- Replayable verification: important behavior should be testable through
  scripts and scenarios that agents can run repeatedly.
- Machine-readable output: doctor and harness commands should emit JSON when
  they are meant for agents.
- Progressive disclosure: keep `AGENTS.md` short and link to deeper docs.

## Near-Term Waves

1. Document the contract and repo standards.
2. Build `packages/harness` as the single home for runtime derivation and CLI
   commands.
3. Add `runtime:setup`, `runtime:doctor`, and `ready` commands.
4. Add database readiness checks against an existing Postgres host.
5. Add browser/auth/cookie isolation for local browser work.
6. Add reference scenario replay and smoke-test surfaces.
7. Add structural checks that enforce the harness contract.

## Reference Inputs

- OpenAI's harness engineering article emphasizes repository-local knowledge,
  short agent maps, per-worktree bootability, observability, and mechanical
  guardrails.
- next-forge is a useful Turborepo reference for clear app/package boundaries
  and production-shaped defaults.
- Flue is a useful agent-harness reference for harness/session/sandbox concepts,
  but it is experimental and should be evaluated before adoption.
- `../coldets-v2` is a working local-runtime reference with deterministic
  worktree resource derivation, Portless-backed URLs, and a JSON doctor command.
