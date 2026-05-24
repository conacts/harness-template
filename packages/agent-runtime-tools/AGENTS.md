# Agent Runtime Tools Package Rules

`packages/agent-runtime-tools` owns shared agent runtime tool registry
composition for `@repo/agent-runtime-tools`.

Package status: `incubator` (Incubating).

Reserves a package boundary while the first real lifecycle and ownership model are still being designed.

## First Slice

Compose product-owned tools into a shared registry for runtime hosts. Product
tool implementations stay in the package that owns the product action.

## Decision Checklist

- What owns durable state?
- Is this provider plumbing, a durable primitive, a product domain, or a
  transport adapter?
- Does this package need audit, queues, storage, workflows, documents, or AI?
- If this package owns product behavior that agents can invoke, keep tools in
  `src/tools/` and link them from the owning action manifest with a structured
  tool surface.
- What is the one product state transition this package makes authoritative?
- Does that transition need all-or-nothing audit?
- If yes, add `service/transactions/` beside the service logic that owns that
  transition.
- Do not put transaction runners in repositories.
- Do not wrap providers, queues, workflows, email, storage, Stripe, or AI calls
  in database transactions.
- What is the first end-to-end proof path?
- Which repo docs must be updated in the same change?

## Do

- Read `docs/harness/architecture.md` before changing package boundaries.
- Read `docs/harness/tool-action-journey-closure.md` before adding
  product-owned tools, action tool surfaces, or agent/tool journey coverage.
- Keep package-owned behavior in this package; routes and framework adapters
  belong in apps or `packages/api`.
- Keep concrete product tools in their owning packages. This package should
  import and compose registered tools; it should not execute product behavior
  itself.
- Add `src/audit/` only when this package emits audit events. Keep audit
  actions and recorders there.
- Add `src/queues/` only when this package publishes or handles queue events.
  Keep queue publishers and handlers there.
- Use `pnpm gen tool` for product-owned AI SDK tools, then add action tool
  surface metadata, action coverage catalog metadata when stable, and an
  agent/tool journey before treating the tool surface as complete.

## Do Not

- Do not read raw environment variables outside package-owned `env.ts` files.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not create a tool in `packages/tools`; product tools live with the package
  that owns the product action.
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
- Do not put transaction runner code in repository modules.
- Do not hold a database transaction open while calling providers, queues,
  workflows, email, storage, Stripe, or AI.
