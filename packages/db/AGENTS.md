# DB Package Rules

`packages/db` owns Drizzle schema, migrations, database clients, and
DB-specific testing helpers.

## Do

- Read `docs/harness/database.md` before changing schema or migrations.
- Keep schema definitions canonical here and export table-local types when they
  help packages avoid duplicating shapes.
- Use `pnpm db:setup` before DB-dependent verification.
- Use `pnpm db:generate` and review generated migrations before committing
  schema changes. When refreshing the baseline custom updated-at migration, run
  `pnpm db:generate:updated-at` and keep the drift test passing.
- For incremental schema additions with an `updatedAt` column, add the
  table-specific trigger to the generated migration after the table exists.
- Keep cleanup, builders, and factories under `src/testing`.

## Do Not

- Do not put product use-case logic or API authorization policy in this package.
- Do not hand-create per-worktree databases outside `pnpm harness db setup`.
- Do not make tests depend on a shared developer database.
- Do not bypass database-managed `updated_at` behavior in application code.
