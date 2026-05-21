# API Package Rules

`packages/api` owns shared Hono app construction, API middleware, app-owned
domain modules, and thin HTTP adapters for behavior packages.

## Do

- Read `docs/harness/api.md` before changing module boundaries.
- Treat `src/modules/projects` as the golden-standard app-owned domain module.
- Use `pnpm gen api-module --args name=<plural>` for new app-owned domains.
- For package-backed modules such as `src/modules/documents`, keep persistence
  and provider behavior in the owning package and document the adapter boundary.
- Keep routes as adapters: parse input, attach auth context, run Effect service
  programs, and serialize responses.
- Keep module errors, schemas, repository boundaries, route-error mapping, and
  tests co-located inside the module.
- Inject `AuditService` for product-visible lifecycle history. Map audit
  failures into local typed errors and test successful audit writes plus failure
  paths.
- Add OpenAPI coverage for public routes.

## Do Not

- Do not put Better Auth configuration, DB schema, or CLI behavior here.
- Do not deep-import another module's internals; export through its `index.ts`.
- Do not run Effect inside repositories or services just to return a Promise.
- Do not add unauthenticated credential-management routes.
