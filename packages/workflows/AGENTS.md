# Workflows Package Rules

`packages/workflows` owns Vercel Workflow definitions and starter helpers.

## Do

- Read `docs/harness/workflows.md` before changing workflow modules.
- Use `pnpm gen workflow-module --args name=<workflow-name>` for new workflow
  modules.
- Keep Vercel Workflow as the durable outer runtime and Effect as the internal
  typed execution model.
- Use Effect Schema for workflow input, result, and run contracts.
- Run Effects at workflow or step boundaries only.
- Add module-local dependency services only when a step owns real IO.

## Do Not

- Do not introduce repo-wide workflow dependency layers before duplication
  proves the need.
- Do not run long workflow logic directly from cron or API routes.
- Do not use workflow starter stubs as finished product behavior.
