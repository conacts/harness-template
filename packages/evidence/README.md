# @repo/evidence

Durable evidence behavior for the harness template.

Read `docs/harness/evidence.md` before changing this package.

## Scope

This package should own:

- evidence claim lifecycle behavior;
- citation records that point to documents, chunks, and source spans;
- support-status transitions for claims;
- package-specific typed errors and Effect-backed service behavior;
- package-owned repository queries;
- reusable test builders, factories, and memory repositories under
  `src/testing/`;
- package-local audit recorders under `src/audit/`.

This package should not own HTTP routes, CLI commands, app process wiring, or
product-specific answer/questionnaire behavior.

## Service Surface

Use `createEvidenceService` for package behavior. The initial durable service
should expose claim creation, citation attachment, citation listing, claim
listing, claim lookup, and support-status updates.

Keep expected failures in `src/errors.ts`, and prefer package-specific error
wrappers when downstream providers, audit, queues, or repositories fail.
