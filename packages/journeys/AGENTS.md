# Journeys Package Rules

`packages/journeys` owns cross-package e2e journeys for the harness template.
It is test infrastructure, not product runtime.

## Do

- Read `docs/harness/testing.md` before changing journey behavior.
- Keep runtime helpers directly under `src/`: `env.ts`, `api-client.ts`,
  `scenario.ts`, `test.ts`, and similarly small files.
- Keep reusable journey building blocks under `src/steps/`.
- Keep full journeys under `src/journeys/*.e2e.test.ts`.
- Exercise product behavior through the running API first. Use direct database
  access only for setup, cleanup, or verifying durable side effects that do not
  have API visibility yet.
- Use `createOrganizationAdminWorkspaceJourney` as the default fixture for
  org-scoped flows.
- Keep cleanup explicit and idempotent. Journey resources must be removable by
  the generated organization, user, API key, and workspace ids.

## Do Not

- Do not import API module internals, repositories, or app process shells.
- Do not make journey tests part of product packages once the flow crosses
  package boundaries.
- Do not add production code or package-owned domain services here.
- Do not skip cleanup when an assertion fails.
