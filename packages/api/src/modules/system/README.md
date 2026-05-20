# System Module

System exposes infrastructure-facing API process checks.

The module currently exposes:

- `GET /health`: process liveness. This should not check external dependencies.
- `GET /ready`: dependency readiness. This returns a dependency report and uses
  `503` when a required dependency is unavailable.

This module intentionally has no repository layer. It does not own application
data; it only reports whether the API process and required infrastructure are
ready to serve requests.

Keep tests module-local and dependency-light. Add DB-backed integration tests
only if system starts owning behavior beyond the injected readiness checks.
