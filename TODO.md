# TODO

Deferred harness work that is useful, but not currently blocking feature
development:

- Resource cleanup: revisit when per-worktree database, browser, or auth
  artifacts become painful to retire manually.
- Browser/auth/cookie isolation: define `.harness/browser/`, Playwright
  auth-state conventions, and cookie rules once the web app has meaningful
  authenticated flows.
- API-driven CLI generation: investigate Hono/OpenAPI-to-CLI tooling before
  expanding hand-written domain CLI commands.
- Testing maturity: add scenario helpers only after repeated setup becomes a
  named domain concept.
