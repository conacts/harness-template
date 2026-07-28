# Access Package Rules

`packages/access` owns shared authorization decision vocabulary and policy
evaluation for `@repo/access`.

Package status: `durable-primitive`.

## Read First

- `docs/harness/architecture.md` before changing package boundaries.
- `docs/harness/actions.md` before changing action permission interpretation.
- `docs/harness/api-keys.md` before changing API key actor behavior.

## Do

- Keep identity, sessions, API keys, memberships, and Better Auth integration in
  `packages/auth`.
- Keep capability declarations in `packages/actions`; this package evaluates
  access policy and must not execute product actions.
- Read `@repo/actions` through injected action registries. Do not import the
  root `actions.manifest.ts` file into this package.
- Use Effect for policy evaluation, dependency access, and typed failures.
- Use `Schema.TaggedErrorClass` for expected access failures.
- Keep reader ports read-only. Access readers may inspect authorization facts,
  but they must not mutate product state.
- Keep reusable unit-test facts and memory adapters under `src/testing/` and
  export them through `@repo/access/testing`.
- Enforce access in product services before sensitive reads or mutations so API,
  tools, agents, workflows, CLI, SDK, and direct service callers share the same
  decision.

## Do Not

- Do not parse API key headers, session cookies, or raw credentials here.
- Do not reuse `AuditActor` as the access actor shape; audit actors intentionally
  omit authorization scope and permission facts.
- Do not import Hono routes, app runtimes, CLI commands, or product
  repositories directly into the policy evaluator.
- Do not create audit, queue, database, or provider folders until this package
  owns real behavior that needs them.
- Do not silently bypass workflow or system actors; trusted actor behavior must
  be explicit and tested.
