# @repo/evidence

Reusable package behavior for the harness template.

This package was generated with `pnpm gen package`. Replace this starter text
as soon as the package owns a concrete lifecycle.

## Scope

This package should own:

- package-specific typed errors;
- Effect-backed service behavior once behavior exists;
- reusable test builders and factories under `src/testing/`;
- package-local audit recorders under `src/audit/` only when this package emits
  audit events;
- package-local queue publishers and handlers under `src/queues/` only when this
  package publishes or handles queue events.

This package should not own HTTP routes, CLI commands, app process wiring, or
product-specific behavior unless this package is explicitly the reusable owner.

## Service Surface

Use `createEvidenceService` for package behavior. The generated starter
only exposes `checkHealthEffect`; replace it with real use-case methods when
the package owns real behavior.

Keep expected failures in `src/errors.ts`, and prefer package-specific error
wrappers when downstream providers, audit, queues, or repositories fail.
