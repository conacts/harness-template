# Threat Model

This document is the durable security model for the harness template. Use it
when reviewing package changes, designing new runtime surfaces, adding provider
integrations, or deciding whether a bug has security impact.

It is intentionally repository-level. Package docs can add narrower rules, but
they should not weaken these boundaries.

## Assets

Protect these assets first:

- organization and workspace data;
- Better Auth users, organizations, members, sessions, and API keys;
- raw credentials, provider secrets, OAuth tokens, bearer tokens, session
  cookies, and local env files;
- audit history and lifecycle records;
- documents, document versions, parse runs, chunks, and source spans;
- evidence claims, citations, source links, and support-status history;
- connector records, external resources, fetched artifacts, cursors, and stable
  credential references;
- stored exports and storage object metadata;
- AI operations, chat transcripts, assistant turns, agent runs, tool
  invocations, approvals, and artifacts;
- queue messages, workflow state, cron triggers, and provider-side side
  effects;
- local worktree runtime state, including generated env files, derived
  database names, portless URLs, browser state, MCP env, and local logs.

## Trust Boundaries

The main boundaries are:

- **HTTP boundary**: Hono API routes, Better Auth routes, Next.js app routes,
  middleware, cookies, headers, request bodies, query strings, and OpenAPI
  adapters.
- **Credential boundary**: Better Auth sessions and API keys become normalized
  actor context before downstream packages see them.
- **Tenant boundary**: `organization` is the tenant and auth boundary.
  `workspace` is an organization-owned product container, not a tenant.
- **Service boundary**: routes, tools, agents, workflows, CLI commands, and cron
  jobs should reach the same service-layer authorization decision for sensitive
  reads, writes, and side effects.
- **Provider boundary**: Stripe, Resend, Vercel, Blob storage, queues,
  analytics, AI providers, connector providers, and future marketplace services
  are outside the repo trust boundary.
- **Artifact boundary**: uploaded documents, connector-fetched resources,
  parsed chunks, evidence source material, export bodies, and rendered content
  can carry attacker-controlled data across storage, parsing, rendering, and AI
  workflows.
- **Agent/tool boundary**: agent plans, tool inputs, delegated runs, approvals,
  and tool outputs can request privileged actions and must not bypass product
  policy.
- **Agent-skill boundary**: external skill payloads are model-visible prompts
  with full agent permissions. Review intentional skill package, source, ref,
  and path changes like dependency updates. Generated installation payloads
  remain ignored and refreshable.
- **Local runtime boundary**: worktree-derived DBs, ports, env files, browser
  state, logs, and MCP server configuration must stay isolated from sibling
  worktrees and production resources.

## Input Classes

Treat these as attacker-controlled or cross-boundary unless a package doc proves
otherwise:

- HTTP headers, cookies, request bodies, query strings, path params, and
  uploaded files;
- raw API keys and bearer credentials;
- organization ids, workspace ids, resource ids, action ids, tool ids, run ids,
  and provider ids supplied by a caller;
- document text, markdown, CSV, parsed content, source spans, and metadata;
- connector-synced provider records, cursors, URLs, filenames, MIME types, and
  fetched bytes;
- AI chat messages, prompts, model outputs, tool-call arguments, and generated
  artifacts;
- export titles, formats, source resource references, and body content;
- queue, workflow, cron, webhook, and provider callback payloads;
- database rows previously written from any external or user-controlled path;
- CLI flags and local env values when they influence filesystem paths,
  processes, provider calls, credentials, database URLs, or generated runtime
  files.
- External agent-skill instructions, references, scripts, and assets restored
  from repository-pinned sources.

Developer-authored code, migrations, tests, and generator templates are trusted
only after review. Do not treat generated code as safe just because it came from
a generator; the generator contract and generated output both need review when
security boundaries move.

## Required Invariants

These invariants should hold across the repository:

- Better Auth owns user, organization, member, session, and API-key tables and
  behavior.
- API keys use `x-api-key` as the transport header. Do not accept keys in URLs,
  request bodies, cookies, or path parameters.
- Raw API keys are returned only from explicit creation commands. List, revoke,
  context, verification, audit, logs, diagnostics, and errors must use sanitized
  records.
- `enableSessionForAPIKeys` stays disabled so API keys do not become Better Auth
  sessions.
- Downstream packages receive normalized actor context, not raw auth headers or
  cookies.
- API middleware can reject obviously missing or under-permissioned
  credentials, but product services own the authorization decision for
  sensitive reads, mutations, and side effects.
- Organization id checks must compare the actor's organization against the
  requested resource owner before returning or mutating tenant-owned data.
- Audit actors are lifecycle history, not authorization input. Do not derive
  permissions from audit metadata.
- Required audit writes fail loudly. Do not silently drop audit for product
  lifecycle events that require it.
- Logs, audit metadata, CLI output, test failure output, and machine-readable
  diagnostics must redact API keys, tokens, cookies, provider credentials,
  secrets, raw prompts, raw provider responses, and large customer payloads.
- Browser applications must send a nonce-based CSP and baseline security
  headers on document responses. Keep script execution nonce-based and never
  enable `unsafe-inline` for scripts in production. Keep CSP sources explicit;
  narrowly scope any required style exception to documented component or
  provider behavior, and do not enable wildcard sources or broad third-party
  allowlists. Browser-to-API adapters must forward a bounded request id so an
  operator can correlate an exposed failure with its redacted API request log.
- Local worktrees must derive isolated resources. Do not fall back silently to
  shared databases, production env, shared browser state, or production MCP
  connections.
- Secret-bearing local runtime and Codex files must be private and complete:
  use mode `0600` files inside mode `0700` state directories, repair modes on
  rerun, publish replacements atomically, and reject symbolic-link or
  non-directory path components beneath the canonical worktree root before
  private reads, writes, or removal. Local auth and ingress secrets derive from
  private random worktree seed material, never public path, slug, or database
  inputs alone.
- Machine-local worktree resource ownership must be serialized and durable.
  Canonical realpaths identify implicit owners; explicit workspace overrides
  are exclusive; private local leases must match the machine registry; and
  direct ports may be reclaimed only after the recorded checkout disappears.
  Malformed or foreign lease state is an error, never permission to overwrite.
- Provider packages should store stable credential references and safe metadata,
  not raw provider credentials or full provider payloads.
- Queues, workflows, cron, agents, and tools must preserve the same actor,
  tenant, and permission facts that a synchronous API call would use.
- Generated skill payloads under `.agents/skills/` remain ignored, refreshable
  installation output. Restore them through the pinned Skills CLI. Routine
  payload or `computedHash` drift is not a delivery blocker and should not be
  committed. Review `skills-lock.json` when intentionally adding, removing, or
  updating a skill package, source, ref, or path, or when refreshing the
  baseline alongside a Skills CLI/tooling update.

## High-Impact Failure Modes

Prioritize review effort around these bug classes:

- missing authentication or authorization on product routes, Better Auth
  helpers, CLI surfaces, cron routes, tools, workflows, webhooks, and provider
  callbacks;
- cross-organization or cross-workspace data exposure, mutation, export,
  connector fetch, AI transcript access, or audit read;
- API-key verification, prefix/config confusion, raw key leakage, or API keys
  impersonating users;
- service-layer policy bypass where a route checks one permission but the
  service can be reached from another entrypoint without equivalent checks;
- SSRF or unsafe outbound fetch through connectors, artifact materialization,
  webhooks, storage, AI/tool adapters, or user-configurable URLs;
- command, shell, template, expression, or dynamic import injection in local
  harness tooling, generators, provider adapters, or artifact workflows;
- SQL/query injection or unsafe selector construction in repositories and
  direct database helpers;
- path traversal, arbitrary file read/write/delete, unsafe archive handling, or
  content-type confusion in uploads, exports, storage, local runtime files, and
  generated artifacts;
- unsafe parsing or denial of service from documents, CSV/Markdown, provider
  payloads, queue payloads, model outputs, or future structured import formats;
- stored XSS or unsafe rendering from documents, exports, evidence text,
  connector content, chat transcripts, model output, or provider-synced
  metadata;
- secret leakage through logs, audit, errors, diagnostics, generated env files,
  local MCP config, screenshots, or persisted artifacts.

## Severity Calibration

Use this calibration for security reviews and hardening issues.

**Critical**

Use critical for unauthenticated or under-authorized compromise of tenant data,
credential material, production secrets, provider-side privileged operations,
or arbitrary code execution in a runtime or agent context.

Examples:

- a caller can use one organization's API key to read or mutate another
  organization's documents, evidence, exports, connectors, agents, or
  workspaces;
- an unauthenticated route creates, lists, revokes, or verifies raw
  credentials;
- a connector fetch primitive can read cloud metadata, local services, or
  internal admin endpoints and persist the result;
- local harness or generator input reaches shell execution or executable file
  writes.

**High**

Use high for significant privilege escalation or sensitive data exposure with a
realistic prerequisite such as a valid account, API key, provider callback, or
operator-triggered workflow.

Examples:

- a same-tenant member can perform an admin-only API-key, billing, connector, or
  workflow action;
- list, revoke, context, audit, logging, or diagnostics output exposes raw API
  keys or provider tokens;
- a workflow, queue handler, tool, or agent run can call a provider outside the
  actor's organization;
- a stored XSS path can execute script in a first-party app for privileged
  users.

**Medium**

Use medium for narrower authorization mistakes, limited sensitive metadata
exposure, validation gaps that could become high with a nearby feature, or
defense-in-depth breaks around important boundaries.

Examples:

- a route and service enforce slightly different permission sets;
- malformed import or export metadata can cause a controlled failure in a
  request worker but not broader compromise;
- local diagnostics expose sensitive ids or paths but not secrets;
- deny-path tests are missing for a newly sensitive helper.

**Low**

Use low for hardening and documentation drift with limited current
exploitability.

Examples:

- a package doc omits a relevant security invariant but code is still safe;
- a test fixture models insecure values without runtime reachability;
- a local-only command has unclear but non-dangerous failure output.

## Review Checklist

Before merging a security-sensitive change, answer these questions:

- What actor crosses the boundary: session user, API key, agent, workflow,
  cron/system actor, provider callback, or local operator?
- Which organization owns every resource id in the request and response?
- Does the service enforce the authorization decision, or only the route?
- Can this code be reached from API, CLI, tool, agent, workflow, cron,
  provider callback, or test/bootstrap helpers?
- Are raw credentials, secrets, prompts, provider payloads, or customer content
  excluded from logs, audit, errors, and diagnostics?
- Does any attacker-controlled input reach a query, URL fetch, filesystem path,
  process execution, parser, renderer, template, AI tool call, or provider
  side effect?
- If the operation writes product state, should audit be required and
  transactional with the authoritative write?
- If the operation uses local runtime state, is every resource derived,
  inspectable, and isolated from sibling worktrees and production resources?
