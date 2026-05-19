# Database Standard

The repository uses Drizzle in `packages/db` for schema, migrations, and the
database client.

## Commands

Run `pnpm runtime:setup` before database commands so the current worktree has a
resolved `DATABASE_URL`.

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:studio
```

`pnpm dev` starts the API, web app, React Email preview, and Drizzle Studio
through d3k, Turbo, and portless. `pnpm dev:services` starts the same services
without the d3k wrapper. These commands load `.harness/local/resolved.env` and
fail loudly when that file is missing.

Use `pnpm runtime:doctor` to check whether the selected Postgres server,
derived worktree database, and Drizzle migration state are ready. The harness
does not discover or choose a Postgres port for the developer.

`packages/db/src/env.ts` owns the database environment contract through T3 Env.
Database scripts should import that file instead of reading `process.env`
directly.

## Schema

Keep schema files in `packages/db/src/schema`. Split tables into focused files
and re-export them from `packages/db/src/schema/index.ts` so Drizzle Kit and
application code share the same entrypoint.

The initial identity schema follows Better Auth model names:

- `user`
- `account`
- `session`
- `verification`
- `organization`
- `member`
- `invitation`
- `apikey`

Better Auth owns user, organization, member, session, and API key behavior.
Application-specific tables should reference these canonical tables instead of
creating parallel identity models.
