# App Test Support

Put reusable app-shell test helpers here when application tests need them.

Use the retryable cleanup slot when an e2e hook must retain a teardown callback
after a transient failure and retry it from a later hook such as `afterAll`.
