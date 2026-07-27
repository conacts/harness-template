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
- Product-neutral application core: the reference app should prove reusable
  SaaS control-plane behavior without selecting a fulfillment domain or
  inventing product-specific data.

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

Customer source delivery is agreement-gated and uses one explicit lifecycle:
`managed` for factory-operated changes and updates, `customized` for
customer-controlled modifications with reviewed upgrades, or `ejected` for
independent customer operation without factory support or updates. The
machine-readable modes and delivery record live in `distribution.json`; the
rights, responsibility, transition, and retained-factory boundaries live in
[`distribution-governance.md`](./distribution-governance.md).

## Generic Application Core

The checked-out product application is a reusable control plane, not a sample
business. Its default responsibilities are:

- browser session and account identity;
- organization selection, membership, roles, and invitations;
- workspace context;
- real organization-scoped dashboard reads;
- account, organization, member, API-key, access, and optional billing
  settings;
- product-visible audit evidence; and
- honest loading, empty, unauthorized, unconfigured, provider-failure, and
  retry states.

Product entities, fulfillment workflows, and domain-specific dashboard metrics
belong to the application generated from this template. AI, chat, agents,
documents, evidence, connectors, exports, and their registry packs remain
optional capabilities. The default app must not fabricate their data or require
them to be configured.

## Delivery Authority

Use [`harness-quality.md`](./harness-quality.md) as the durable grading standard
and [`linear.md`](./linear.md) as the repository-side delivery workflow. Linear
team `HAR` owns live scope, order, readiness, priority, blockers, ownership, and
completion:

- [Harness Contract Enforcement](https://linear.app/coldets/project/harness-contract-enforcement-0a6c7a919adc)
  owns active template hardening and backlog revalidation.
- [Generic Application Foundation](https://linear.app/coldets/project/generic-application-foundation-59a314de3d13)
  owns the product-neutral application spine.

[`hardening-queue.md`](./hardening-queue.md) records the completed baseline only.
It is not a live plan. Repository docs define durable architecture and operating
rules; Linear project documents, issues, and relations define what happens next.

The
[Customer Software Factory initiative](https://linear.app/coldets/initiative/customer-software-factory-2d2bf20ca544)
groups the project lanes required for the first supported factory release.
Release membership defines its exact scope, blocker relations define order, and
one terminal issue owns certification. The machine-readable interpretation and
shadow-to-active control boundary live in
[`../automation/program-control.md`](../automation/program-control.md).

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
