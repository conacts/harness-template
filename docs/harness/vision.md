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

## Distribution Model

The checked-out repository is the full, product-shaped reference variant. It
proves that the harness and reusable capabilities work together; it is not the
minimum output every future consumer must adopt.

Smaller projects should be able to install source-owned capabilities and
curated packs while preserving the same agent-legibility, isolation, typed-core,
and verification contracts. The first registry pilot now proves this ownership
model for a kernel item, capability item, provider adapter, and composed pack;
the remaining eligible packages are candidates, not publication promises. Read
[`template-distribution.md`](./template-distribution.md) for the roles,
ownership model, registry boundary, rename scope, and delivery order.

## Current Hardening Waves

Use [`harness-quality.md`](./harness-quality.md) as the durable grading
standard for these waves.

1. Keep docs, generators, action coverage, and repository classifications
   aligned with the current golden-standard modules.
2. Classify public versus internal service methods before publishing more
   durable capabilities.
3. Close selected authorization, durable-resource-link, side-effect, and
   minimum-permission journey boundaries before broadening registry packs.
4. Add registry lifecycle behavior such as hosted delivery, receipts, upgrades,
   and uninstall only after the source-install contract is stable.
5. Deepen browser/auth/cookie isolation once the browser surface has real
   product behavior to test, and add teardown only for resources that outlive a
   checkout.

The issue-backed order for the current wave lives in
[`hardening-queue.md`](./hardening-queue.md).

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
