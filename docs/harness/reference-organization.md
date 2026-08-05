# Reference Organization Test Scenario

`createReferenceOrganizationScenarioForTesting` from `@repo/auth/testing`
creates the canonical multi-role organization graph for tests that need real
Better Auth users, memberships, and browser sessions.

This function is an ephemeral, scope-owned test fixture. It persists records
only in the current worktree test database and requires explicit cleanup. The
separate `reference-organization` example composes it with a workspace for
explicit local materialization; ordinary scenario consumers must keep using the
test lifecycle described here.

The public testing entrypoint is safe to import statically before runtime
environment setup. Importing it does not read the database environment, create
a database client, or initialize the Better Auth Test Utils instance. Those
resources initialize lazily on the first acquisition or session request.
Callers must still load the resolved harness environment before that first
operation; lazy initialization makes imports inert, not database operations
environment-independent.

Before acquisition, the helper reads the current checkout's nearest
`.harness/local/resolved.env`, verifies that `DATABASE_URL` selects that exact
local host, port, and database, and checks that the current schema is ready. An
inherited `HARNESS_DATABASE_NAME` is not evidence of ownership. A missing or
mismatched target fails with `pnpm db:setup` guidance instead of writing to a
shared or stale database. The target comparison uses the reusable test-only
`assertCurrentWorktreeTestDatabaseTarget` guard from
`@repo/harness/testing/env`; suites that perform direct builder or cleanup
writes must run the same guard in their own `beforeAll` rather than relying on
this fixture to protect unrelated writes.

## Public Contract

```ts
import { createReferenceOrganizationScenarioForTesting } from "@repo/auth/testing"

const scenario = await createReferenceOrganizationScenarioForTesting({
  scopeId: "settings-e2e-01",
})

try {
  const adminSessionCookie = await scenario.admin.getBrowserSessionCookie()

  // Give the credential directly to the isolated test client that needs it.
  // Do not log, snapshot, persist, or return it from test diagnostics.
  await exerciseSettingsAsAdmin(adminSessionCookie)
} finally {
  await scenario.cleanup()
}
```

The scenario exposes:

- `organization`, with stable `id`, `name`, and `slug`;
- `owner`, `admin`, and `member`, each with a stable user, role, membership,
  lazy `getBrowserSessionCookie()`, and `setPassword()` function;
- `outsider`, with a stable user, `role: null`, `membership: null`, and a lazy
  session function that does not select the reference organization, plus
  `setPassword()`;
- `scopeId`, so diagnostics can identify the owning test without exposing
  credential material; and
- idempotent `cleanup()`.

`releaseForLocalMaterialization()` is an adapter-only lifecycle transfer used
by `@repo/examples/local` after it has created a complete durable graph and
receipt. Test suites must not call it; they retain `cleanup()` ownership.

The privileged Better Auth Test Utils context remains private to
`packages/auth`. Consumers use only the typed `@repo/auth/testing` export.
There is no test-only HTTP route or production auth bypass.

## Reference Graph

The repository's auth access-control implementation remains the source of truth
for exact permissions. The scenario gives tests these representative actors:

| Actor | Membership | Active organization after lazy session creation | Intended checks |
| --- | --- | --- | --- |
| `owner` | `owner` | reference organization | full organization lifecycle, including owner-only deletion or ownership rules |
| `admin` | `admin` | reference organization | organization settings, member and invitation administration, API keys, and workspace mutations |
| `member` | `member` | reference organization | allowed organization, membership, API-key, and workspace reads plus denied mutations |
| `outsider` | none | none | authenticated non-member, missing active organization, and tenant-denial paths |

Use the returned user and membership records in selectors and assertions.
Better Auth generates membership identifiers when it adds members, so callers
must not reconstruct those identifiers from the scope.

The public `@repo/examples` reference-organization graph therefore represents
owner, admin, and member relationships as typed role assignments without
membership IDs. Only `@repo/examples/local` materialization can receipt the
real membership records returned by Better Auth.

This graph is appropriate when a test needs role comparisons, real session
resolution, organization settings, membership mutation, or an authenticated
non-member control. Prefer a smaller builder or factory when a test needs only
one database record. Prefer an application scenario or journey when the setup
also owns workspaces, API keys, documents, provider state, or another
cross-package lifecycle.

## Scope Ownership

`scopeId` must:

- contain 1-32 characters;
- begin with a lowercase ASCII letter or number; and
- otherwise contain only lowercase ASCII letters, numbers, or hyphens.

The caller must give every concurrently live scenario a distinct scope. Derive
the scope from bounded test, worker, or run metadata; do not use a customer,
email address, credential, or other sensitive value.

Creation reserves the scope in the current process, then persists the
deterministically named organization as the first database write. Immediately
after each organization or user write succeeds, acquisition retains the
returned stable identifier when valid and the deterministic expected identifier
as a cleanup fallback before decoding or asserting the returned Better Auth
record. A malformed adapter result therefore cannot strand a successfully
written scope claim or user. The organization's unique identifier is the
database-level scope claim. A second caller using the same live scope fails
before it can create users, so concurrent callers cannot share or partially own
the same mutable graph. Cleanup releases the process-local reservation only
after database cleanup succeeds, allowing a later test to reuse the scope
safely.

The organization and user identities are deterministic for a scope. Membership
identifiers are created by Better Auth and remain stable for the acquired
scenario.

## Sessions And Credentials

Scenario acquisition creates no sessions. Each actor creates its session on the
first call to `getBrowserSessionCookie()` and caches that in-flight or completed
result for the actor. Repeated or concurrent calls therefore do not accumulate
duplicate sessions. A failed session attempt remains retryable.

The owner, admin, and member session functions select the reference organization
through Better Auth. The outsider receives an authenticated session without an
active organization, preserving a useful negative control. Session creation is
unavailable once cleanup begins.

`setPassword()` calls Better Auth's credential endpoint so Better Auth owns
password hashing and account linkage. Its temporary privileged test session is
signed out before the function resolves. Callers generate a runtime-only
password, pass it directly to the actor and browser client, and never include it
in a fixture, receipt, diagnostic, or committed source.

Cookies and other Better Auth credential material belong only at the test-client
boundary. Never include them in logs, snapshots, receipts, thrown-error
metadata, screenshots, fixture objects, committed files, or Linear/GitHub
artifacts. Invitation identifiers follow the same rule.

## Cleanup And Consumer Lifecycle

Call `cleanup()` in an outer `finally` block for every acquired scenario. For
browser tests, close browser processes and finish durable assertions before
cleanup:

```ts
const scenario = await createReferenceOrganizationScenarioForTesting({
  scopeId: "member-access-01",
})
const browser = createIsolatedTestBrowser()

try {
  await browser.setCookie(await scenario.member.getBrowserSessionCookie())
  await exerciseMemberAccess(browser, scenario)
  await assertDurableEffects(scenario.organization.id)
} finally {
  try {
    await browser.close()
  } finally {
    await scenario.cleanup()
  }
}
```

Cleanup waits for session creation and password writes already in flight, then
removes scenario sessions, memberships, organization-owned test resources, the
organization, and users through the shared database cleanup boundary. It
tolerates renamed users or organizations and removed or changed memberships
because ownership is based on stable identifiers rather than the original graph
shape.

Concurrent cleanup calls share one attempt. Calling cleanup again after success
is a no-op, while a failed cleanup can be retried. If acquisition fails after a
partial write, the helper attempts bounded cleanup before returning the original
failure. If both acquisition and that cleanup fail, it reports both failures so
stranded test data cannot be mistaken for a clean rollback, then releases the
process-local reservation without deleting additional data. It does not replay
that failed cleanup: after external reconciliation, the deterministic
identifiers could belong to another process. A later acquisition contends on
the deterministic organization claim without deleting it. The claim blocks
unsafe reuse while it exists, and removing stranded rows allows the same test
process to retry the scope.

When an e2e suite retains `cleanup` outside the test body, clear that callback
only after cleanup succeeds. Keep a failed callback for a bounded final
`afterAll` attempt so Vitest continuing after a failed `afterEach` cannot turn a
retryable teardown into stranded state. Use `createRetryableCleanupSlot` from
`@repo/harness/testing/cleanup`, and retry the slot in `beforeEach` before a
later test body can acquire resources. A later test cannot replace cleanup that
is still pending. If the same suite also creates collision records or other
direct database fixtures, retain those identifiers in a separate cleanup slot:
register the slot before the write, add each identifier immediately after its
write succeeds, and attempt both slots from the before-test, after-test, and
final hooks. A test-local `finally` without retained state is insufficient
because a transient cleanup failure would discard the only identifiers needed
by the next retry.

Do not retain a scenario as a reusable module-global fixture, share it across
independently scheduled tests, or depend on another test to clean it. Do not use
its deterministic identities as durable application references.

## From Probe To Durable Test

Use `.experiments/` for a disposable probe while learning an auth or package
boundary. Promote the probe when its behavior becomes part of the repository
contract:

- repeated auth-owned role or session setup becomes a focused test using this
  scenario;
- reusable package-local record setup becomes a factory, builder, or package
  scenario;
- a cross-package product graph becomes an `@repo/examples` scenario or a
  journey; and
- persistent, refreshable local data requires a separately owned
  seed/materializer rather than changing this ephemeral fixture.

Delete the disposable probe after promotion. An ignored script or application
must not remain the only proof of behavior that future changes depend on.
