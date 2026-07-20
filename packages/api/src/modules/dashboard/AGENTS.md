# Dashboard API Module Rules

`packages/api/src/modules/dashboard` owns API behavior for the app-owned
`dashboard` module.

## Do

- Keep this module as a Hono/OpenAPI adapter plus app-owned service only while
  the behavior is not reusable enough for a package.
- Keep routes thin: authenticate, validate input, call the module service, and
  serialize responses.
- Keep expected failures in `errors.ts` and map them in `route-errors.ts`.
- Use Effect for service behavior, repository access, and typed failures.
- Keep tests beside the module and reusable test helpers under `testing/`.

## Do Not

- Do not import app runtime shells from `apps/*`.
- Do not duplicate persistence that an existing package already owns.
- Do not add audit or queue behavior inline in routes. If this module starts
  coordinating audit events, queues, workflows, or multiple packages, write down
  the flow and consider extracting an owning package.
