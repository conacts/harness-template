# Logger

`packages/logger` is the shared operational logging boundary for this template.
It wraps `evlog` so apps can emit structured wide events without each app
choosing its own logger shape.

## What Logger Is For

Use logger for runtime diagnosis:

- HTTP request logs;
- provider API failures;
- queue and workflow execution details;
- agent-readable local logs;
- structured error context that helps an operator debug a failed process.

Logger events are telemetry. They are useful for understanding runtime behavior,
but they are not the durable product record.

## What Logger Is Not For

- Durable lifecycle history belongs in `packages/audit`.
- Product analytics belongs in `packages/analytics`.
- Platform-level metrics and function logs belong to Vercel Observability.
- Security-sensitive content should not be logged.

Do not log raw prompts, document contents, chunk text, cookies, authorization
headers, API keys, provider tokens, customer secrets, or full provider
responses. Prefer IDs, counts, statuses, stable action names, and typed failure
codes.

## Configuration

The logger package owns these optional variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `LOGGER_SERVICE_NAME` | `harness-template` | Service name attached to evlog environment context. |
| `LOGGER_ENVIRONMENT` | `VERCEL_ENV`, `NODE_ENV`, then `development` | Environment attached to evlog environment context. |
| `LOGGER_LEVEL` | `info` | Minimum level for evlog's global tagged `log` API. |
| `LOGGER_DRAIN` | `console` | Drain mode: `console`, `fs`, `posthog`, or `none`. |
| `LOGGER_FS_DIRECTORY` | `.evlog/logs` | Local filesystem drain directory when `LOGGER_DRAIN=fs`. |
| `POSTHOG_LOGS_API_KEY` | none | Server-side PostHog project API key for the operational logs drain. Required when `LOGGER_DRAIN=posthog`. Must start with `phc_`. |
| `POSTHOG_LOGS_HOST` | `https://us.i.posthog.com` | PostHog Logs ingest host. Use the explicit logs host, not `NEXT_PUBLIC_POSTHOG_HOST`. |

`LOGGER_DRAIN=console` means evlog console output only. `LOGGER_DRAIN=fs` adds a
local filesystem drain for agent-readable logs. `LOGGER_DRAIN=posthog` sends
operational logs to PostHog Logs through evlog's OTLP-backed PostHog drain.
`LOGGER_DRAIN=none` silences evlog console output for that process.

`.evlog/` is ignored by git. It is local runtime state.

## Production Drain

PostHog Logs is the first supported remote operational log drain. It is opt-in:

```env
LOGGER_DRAIN=posthog
POSTHOG_LOGS_API_KEY=phc_*****
POSTHOG_LOGS_HOST=https://us.i.posthog.com
```

Use these variables in the API app or another server process that initializes
`@repo/logger`. Do not set them in `packages/analytics`; product analytics and
operational logging intentionally have separate contracts.

Do not reuse `NEXT_PUBLIC_POSTHOG_HOST` or
`NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` for logs. The public PostHog variables
belong to browser/product analytics. `POSTHOG_LOGS_API_KEY` is a server-side
setting in this repository and should be scoped to the server processes that
emit operational logs.

The logger package always configures the PostHog adapter in `logs` mode, not
`events` mode. Logs should appear in PostHog Logs, not product analytics
funnels or dashboards.

## Local Agent Workflow

Root local dev commands enable the filesystem drain by default:

```bash
pnpm dev
pnpm dev:d3k:servers
pnpm dev:services
pnpm dev:direct
```

Those commands set:

```bash
LOGGER_DRAIN=fs
LOGGER_FS_DIRECTORY="$PWD/.evlog/logs"
```

The absolute directory keeps logs under the repository root even when Turbo runs
an app script from an app workspace directory.

Use these root commands to inspect local structured logs:

```bash
pnpm logs
pnpm logs:errors
pnpm logs -- --request-id <request-id>
pnpm logs -- --path /health
pnpm logs -- --service api
```

The commands print JSON containing the scanned count, filters, log directory, and
selected events. They are intended for agents and scripts. Use `pnpm d3k:logs`
or `pnpm d3k:errors` when you need d3k's combined server/browser/network view.

## Usage

Hono apps should import the Hono adapter:

```ts
import { createHonoLoggerMiddleware, type EvlogVariables } from "@repo/logger/hono"

const app = new Hono<EvlogVariables>()

app.use(createHonoLoggerMiddleware())
```

The Hono factory initializes evlog with the package defaults, applies redaction,
and attaches `c.get("log")` for route handlers.

`packages/api` wraps this through `src/middleware/request-logging.ts` so the API
composition root owns request logging. Domain services should not import logger
helpers.

Scripts, queues, and workflow modules can initialize standalone logging at the
process boundary:

```ts
import { initializeLogger, log } from "@repo/logger"

initializeLogger({ serviceName: "worker" })

log.info({ action: "worker.started" })
```

Do not initialize logger inside low-level domain services. Run initialization at
framework, process, CLI, queue, workflow, or provider boundaries, then pass
request-scoped context where useful.

## Relationship To d3k

`d3k` captures server output, browser logs, network events, and screenshots for
local dev sessions. It is the default way to debug `pnpm dev`.

`packages/logger` improves the shape of application logs that d3k and humans
consume. It does not replace d3k. When `LOGGER_DRAIN=fs`, agents can also inspect
`.evlog/logs` directly for structured NDJSON events.

Use both tools for different jobs:

- `d3k` answers "what did the local dev session do across servers and browser?"
- `evlog` answers "what structured request or operation event did the app emit?"
- `pnpm logs:errors` is the fastest first pass for API errors and failing
  requests.

## Safe Log Fields

Prefer stable, low-sensitivity fields:

- `action`: stable operation name such as `workspace.create`.
- `service`: process or adapter name such as `api`.
- `environment`: `development`, `preview`, `production`, or `test`.
- `requestId`: request correlation id.
- `method`, `path`, `status`, and duration-like values.
- resource identifiers such as `organizationId`, `workspaceId`, `documentId`,
  `parseRunId`, and queue message ids.
- counts, booleans, enum states, provider names, retry attempts, and typed error
  codes.
- `failure.name` and package-owned typed failure tags.

When in doubt, log identifiers and state transitions, not payloads.

## Forbidden Log Fields

Do not log:

- raw prompts, model messages, completions, or chain-of-thought-like content;
- document text, chunk text, OCR output, questionnaire answers, or source
  excerpts;
- cookies, session tokens, API keys, bearer tokens, provider credentials, MCP
  keys, or database URLs;
- request/response bodies by default;
- full provider responses;
- authorization headers or all headers;
- customer secrets, payment data, PII, PHI, or sensitive company evidence;
- raw stack traces in custom fields.

If an error must be captured, use a stable code and a small safe context object.
The API error handler records `apiErrorCode`, request id, and error class name;
it intentionally does not copy the thrown message into the log event.

## Adding More Remote Drains

Do not add OTLP, Axiom, Sentry, or another remote drain casually. A remote drain
changes privacy, cost, retention, and operational ownership. Add one only after
documenting:

1. which apps use it;
2. which environments enable it;
3. which fields are redacted;
4. how it differs from product analytics and audit history;
5. how failures are handled.
