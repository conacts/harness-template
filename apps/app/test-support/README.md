# App Test Support

Put reusable app-shell test helpers here when application tests need them.

Use `createRetryableCleanupSlot` from `@repo/harness/testing/cleanup` when an
e2e hook must retain a teardown callback after a transient failure and retry it
from a later hook such as `afterAll`. The shared harness-owned helper keeps
cleanup lifecycle behavior consistent across package integration and app e2e
suites. Retry retained cleanup in `beforeEach` as well, so another test body
cannot acquire resources while an earlier teardown is still pending.
