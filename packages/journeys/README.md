# @repo/journeys

Composable e2e journeys for the harness template.

`packages/journeys` is the home for cross-package flows that are too broad to
co-locate with a single package. It proves user-visible behavior through the
running API while using the harness-managed database for setup, cleanup, and
side-effect verification.

## Scope

This package owns:

- runtime env loading in `src/env.ts`;
- a small API test client in `src/api-client.ts`;
- shared assertions in `src/assertions.ts`;
- reusable setup fixtures in `src/scenario.ts`;
- composable API steps in `src/steps/`;
- full e2e journeys in `src/journeys/*.e2e.test.ts`.

This package should not own product domain services, HTTP routes, app process
wiring, or provider adapters.

## Running Journeys

Journeys expect `pnpm runtime:setup` to have run and the API to be reachable at
the harness-provided `HARNESS_API_URL`.

```sh
pnpm --filter @repo/journeys test:e2e
```

The root `pnpm test:e2e` command runs this package through the harness wrapper.
If the API is not already reachable at `HARNESS_API_URL`, the journey runner
starts the API through portless, runs Vitest, and then tears the managed API
process down.

## First Fixture

`createOrganizationAdminWorkspaceJourney` creates the standard org-scoped test
shape:

```txt
user
  -> organization admin membership
  -> managed organization API key
  -> workspace created through the API
```

Use this as the base for future flows unless a journey is intentionally testing
unauthenticated behavior or authorization failures.

The default fixture API key includes the product action permissions needed by
the current standard journeys. Deny-path journeys should pass a narrower
`permissions` map that still allows setup, then omit only the action permission
being tested.

## Evidence Journey

`src/journeys/evidence.e2e.test.ts` is the first full artifact-workflow kernel
journey. It uses the standard fixture, creates and parses a text document,
creates an evidence claim, attaches a citation to the parsed chunk/source span,
checks duplicate citation and no-op support update conflicts, reads the claim
bundle, and verifies audit events.

Keep this journey API-first. Direct database access belongs only in setup,
cleanup, or audit verification until those side effects have API visibility.

## Documents Journey

`src/journeys/documents.e2e.test.ts` proves the upload-backed text artifact
path. It uses the standard fixture, creates a document, uploads text through the
documents API storage path, creates an upload-backed document version, parses
that version, lists chunks, and verifies document audit events.

## Agent Export Tool Journey

`src/journeys/agent-export.e2e.test.ts` proves the first action/tool/journey
closure path. It starts an agent run through the API, preflights the
`exports.create_markdown` tool through the agent ledger, executes the concrete
export tool, verifies the stored Markdown export and storage object, records the
agent tool result and artifact through the API, then verifies audit events.

## Export Access Denial Journey

`src/journeys/exports.e2e.test.ts` also owns the
`exports.markdown-access-denied` journey. It creates an organization API key
that passes the route-level organization write gate but omits
`export_artifact:create`, then proves `exports.create` fails with the service
access error before export, audit, or export storage rows are written.
