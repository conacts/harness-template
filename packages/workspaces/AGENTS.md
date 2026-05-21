# Workspaces Package Rules

`packages/workspaces` owns the app-owned workspace domain: organization-scoped work
containers, workspace persistence, lifecycle service behavior, audit emission,
and queue event publication.

## Do

- Keep workspaces organization-scoped.
- Use Effect for service behavior, repository operations, dependency services,
  and typed failures.
- Keep workspace-owned Drizzle queries in this package.
- Keep workspace audit event construction inside `src/audit/`.
- Keep workspace lifecycle audit emission fail-loud.
- Keep workspace queue publication behind the package-owned events boundary.
- Use `WorkspaceActorContext` at the package boundary. API adapters should map
  Better Auth/API key context into this package-owned actor shape.
- Use package-local builders, factories, and memory repositories for tests.

## Do Not

- Do not add HTTP routes here; route adapters belong in `packages/api`.
- Do not import `@repo/auth` here. Auth policy and API key verification belong
  in API/auth adapters before calling this package.
- Do not rename this domain again without a dedicated breaking-change pass that
  covers API paths, queues, audit names, CLI commands, generated clients, docs,
  and migrations.
- Do not put organization membership or Better Auth behavior here. Identity and
  organization ownership policy live in `packages/auth`.
