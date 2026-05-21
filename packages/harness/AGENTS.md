# Harness Package Rules

`packages/harness` owns worktree runtime derivation, local resource isolation,
operator diagnostics, and harness CLI commands.

## Do

- Read `docs/harness/worktree-runtime.md` before changing runtime behavior.
- Keep commands idempotent, redacted, and safe to rerun.
- Use Effect for process, filesystem, Git, Postgres, env, and port checks where
  typed failures improve diagnostics.
- Add tests for deterministic naming, env merge order, resource isolation,
  redaction, and failure classification.
- Keep local-only protections explicit for database and MCP behavior.

## Do Not

- Do not silently fall back to shared resources.
- Do not read production env or connect MCP servers to production databases.
- Do not print secrets, raw generated env bundles, cookies, or browser state.
- Do not split harness runtime logic into another package without updating the
  architecture docs first.
