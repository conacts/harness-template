# Local Experiments

This is the ignored workspace for disposable, repository-specific learning and
development aids. Everything under `.experiments/` is ignored except this
README.

Use it for small, free-form work such as:

- one-off scripts that investigate or assist a specific pull request;
- package API trials that exercise declared `@repo/*` exports;
- lightweight applications that compose one or more packages;
- temporary reports, fixtures, or diagnostics that do not belong in the
  product or its durable test suites.

Keep experiments proportional to the question. A single script is preferable
when it answers the question; create an application only when an application
boundary, runtime, or interaction is what needs to be learned. Experiments do
not need a shared framework, generator, or permanent internal architecture.

Useful optional paths are:

```text
.experiments/
  scripts/   PR-specific and one-off development scripts
  apps/      disposable package consumers and learning applications
  output/    generated reports and diagnostics
```

These folders are conventions, not required scaffolding. Create only what the
current investigation needs.

## Boundaries

- Do not add experiments to `pnpm-workspace.yaml` or make tracked code depend on
  them.
- Root formatting, linting, line-count, workspace, and test commands exclude
  this area. Run an experiment's own checks from its directory when useful.
- When an experiment creates its own pnpm workspace, copy the repository's
  `packageManager` value into its local `package.json` before running `pnpm`.
  This keeps nested scripts on the pinned toolchain instead of letting an
  ambient pnpm rewrite lockfile or dependency-build policy during a consumer
  comparison.
- Isolate a nested pnpm consumer from the parent workspace as well. Either add
  a local `pnpm-workspace.yaml` containing `packages: ["."]`, or pass
  `--ignore-workspace` to standalone install commands. The `packageManager`
  field pins the tool version; it does not stop pnpm from discovering and
  running the repository workspace.
- When evaluating consumer ergonomics, import declared package names and export
  subpaths instead of private `packages/*/src/*` paths.
- Keep Effects inside the experiment until the script, CLI, app, or test edge
  runs them.
- Never place credentials, production environment values, browser state,
  cookies, database dumps, or other sensitive material here.
- Use worktree-derived local resources for experiments that need the API,
  database, browser, or providers. Do not connect disposable code to shared or
  production resources.
- Do not cite an ignored experiment as required verification. Promote valuable
  behavior into a tracked unit, integration, journey, browser test, example, or
  operator command before relying on it.
- Assume any experiment can be deleted without notice. Record durable findings
  in tracked docs, Linear, or the relevant pull request.

`.repos/` has a different purpose: it contains ignored checkouts of external
repositories used for source inspection and comparison.
