# CLI Standard

`apps/cli` is the agent-facing smoke-test and interaction surface for the
current application.

## Two CLIs

This repository intentionally has two command surfaces:

- `pnpm harness ...` runs the harness runtime CLI from `packages/harness`. It
  owns worktree infrastructure concerns such as runtime env generation,
  doctor checks, process cleanup, and executing commands with resolved harness
  env. This CLI is backed by Effect CLI, so new harness commands should be
  added as typed `Command` nodes instead of hand-parsing `argv`.
- `pnpm cli ...` runs the application CLI from `apps/cli`. It owns app behavior
  and smoke-test workflows such as health checks, identity checks, API key
  workflows, and app-owned domain commands.

Keep this boundary intact. `packages/harness` should stay reusable across
applications and should not learn product-domain concepts like workspaces.
`apps/cli` can depend on `@repo/harness` for diagnostics, but app commands
should exercise the running API by default.

## Commands

```bash
pnpm cli health
pnpm cli ready
pnpm cli identity
pnpm cli doctor
pnpm cli workspaces list --api-key org_test_... --organization-id org_123
pnpm cli workspaces create --api-key org_test_... --organization-id org_123 --name "Control Plane" --slug control-plane
pnpm cli workspaces get --api-key org_test_... --workspace-id workspace_123
pnpm cli workspaces update --api-key org_test_... --workspace-id workspace_123 --name "Updated Workspace"
pnpm cli workspaces delete --api-key org_test_... --workspace-id workspace_123
pnpm cli documents create --api-key org_test_... --organization-id org_123 --title "Security Policy"
pnpm cli documents create-text-version --api-key org_test_... --document-id doc_123 --organization-id org_123 --content-text "Plain text source."
pnpm cli documents reserve-text-upload --api-key org_test_... --document-id doc_123 --organization-id org_123 --byte-size 1024
pnpm cli documents create-uploaded-text-version --api-key org_test_... --document-id doc_123 --organization-id org_123 --content-text "Plain text source."
pnpm cli documents finalize-uploaded-text-version --api-key org_test_... --document-id doc_123 --organization-id org_123 --storage-object-id obj_123
pnpm cli documents parse-text-version --api-key org_test_... --document-version-id docver_123 --organization-id org_123 --content-text "Plain text source."
pnpm cli documents parse-uploaded-text-version --api-key org_test_... --document-version-id docver_123 --organization-id org_123
pnpm cli documents list-chunks --api-key org_test_... --document-version-id docver_123 --organization-id org_123
pnpm cli connectors connections create --api-key org_test_... --organization-id org_123 --provider-id mock --display-name "Security Drive" --credential-ref-type test_fixture --credential-ref-id mock_fixture
pnpm cli connectors connections list --api-key org_test_... --organization-id org_123
pnpm cli connectors connections get --api-key org_test_... --organization-id org_123 --connection-id conn_123
pnpm cli connectors connections health-check --api-key org_test_... --organization-id org_123 --connection-id conn_123
pnpm cli connectors sync start --api-key org_test_... --organization-id org_123 --connection-id conn_123 --mode incremental
pnpm cli connectors resources list --api-key org_test_... --organization-id org_123 --connection-id conn_123
pnpm cli connectors artifacts fetch --api-key org_test_... --organization-id org_123 --external-resource-id connres_123
pnpm cli connectors artifacts materialize --api-key org_test_... --organization-id org_123 --external-resource-id connres_123 --document-id doc_123
pnpm cli evidence create-claim --api-key org_test_... --organization-id org_123 --claim-text "Vendor encrypts customer data at rest."
pnpm cli evidence list-claims --api-key org_test_... --organization-id org_123
pnpm cli evidence get-claim --api-key org_test_... --organization-id org_123 --evidence-claim-id eclaim_123
pnpm cli evidence get-claim-bundle --api-key org_test_... --organization-id org_123 --evidence-claim-id eclaim_123
pnpm cli evidence attach-citation --api-key org_test_... --organization-id org_123 --evidence-claim-id eclaim_123 --document-id doc_123 --document-version-id docver_123 --document-chunk-id docchunk_123 --relation supports
pnpm cli evidence list-citations --api-key org_test_... --organization-id org_123 --evidence-claim-id eclaim_123
pnpm cli evidence update-support-status --api-key org_test_... --organization-id org_123 --evidence-claim-id eclaim_123 --support-status supported
pnpm cli exports create --api-key org_test_... --organization-id org_123 --source-resource-type evidence_claim --source-resource-id eclaim_123 --title "Evidence Packet" --format markdown --body "## Summary"
pnpm cli exports list --api-key org_test_... --organization-id org_123
pnpm cli exports get --api-key org_test_... --organization-id org_123 --export-id export_123
pnpm cli exports complete --api-key org_test_... --organization-id org_123 --export-id export_123 --storage-object-id obj_123 --checksum-sha256 sha256:... --byte-size 4096
pnpm cli exports fail --api-key org_test_... --organization-id org_123 --export-id export_123 --error-message "Export rendering failed."
pnpm cli chats create --api-key org_test_... --owner-user-id user_123 --title "Questionnaire intake"
pnpm cli chats list --api-key org_test_... --owner-user-id user_123
pnpm cli chats get --api-key org_test_... --chat-id chat_123
pnpm cli chats archive --api-key org_test_... --chat-id chat_123
pnpm cli chats add-participant --api-key org_test_... --chat-id chat_123 --participant-type user --user-id user_123
pnpm cli chats post-message --api-key org_test_... --chat-id chat_123 --role user --source human --parts-json '[{"type":"text","text":"Summarize this."}]'
pnpm cli chats list-messages --api-key org_test_... --chat-id chat_123
pnpm cli chats attach-resource --api-key org_test_... --chat-id chat_123 --chat-message-id chatmsg_123 --resource-type document --resource-id doc_123
pnpm cli chats record-citation --api-key org_test_... --chat-id chat_123 --chat-message-id chatmsg_123 --resource-type document_chunk --resource-id docchunk_123
pnpm cli chats start-stream --api-key org_test_... --chat-id chat_123
pnpm cli chats complete-stream --api-key org_test_... --chat-id chat_123 --stream-id chatstream_123 --response-message-id chatmsg_456
pnpm cli chats fail-stream --api-key org_test_... --chat-id chat_123 --stream-id chatstream_123 --error-message "Provider failed."
pnpm cli chats cancel-stream --api-key org_test_... --chat-id chat_123 --stream-id chatstream_123
pnpm cli agents create-profile --api-key org_test_... --name "Questionnaire Assistant" --slug questionnaire-assistant --default-model-profile fast
pnpm cli agents start-run --api-key org_test_... --objective "Draft questionnaire answers." --origin api --agent-profile-id agent_profile_123
pnpm cli agents list-runs --api-key org_test_... --status running --workspace-id workspace_123 --limit 25
pnpm cli agents list-runs --api-key org_test_... --status running --workspace-id workspace_123 --limit 25 --cursor eyJ2ZXJzaW9uIjox...
pnpm cli agents get-run --api-key org_test_... --agent-run-id agent_run_123
pnpm cli agents record-step --api-key org_test_... --agent-run-id agent_run_123 --sequence 1 --kind tool_call --status completed --title "Fetch evidence"
pnpm cli agents record-tool-invocation --api-key org_test_... --agent-run-id agent_run_123 --tool-id documents.parse --status completed --approval-required false
pnpm cli agents request-approval --api-key org_test_... --agent-run-id agent_run_123 --reason "Tool modifies external state."
pnpm cli agents request-tool-approval --api-key org_test_... --agent-run-id agent_run_123 --tool-call-id call_123 --tool-id documents.parse --reason "Tool modifies external state."
pnpm cli agents resolve-approval --api-key org_test_... --approval-request-id agent_approval_123 --status approved
pnpm cli agents record-artifact --api-key org_test_... --agent-run-id agent_run_123 --artifact-type document_summary --resource-type document --resource-id doc_123
pnpm cli agents complete-run --api-key org_test_... --agent-run-id agent_run_123
pnpm cli agents fail-run --api-key org_test_... --agent-run-id agent_run_123 --error-message "Provider failed."
pnpm cli agents cancel-run --api-key org_test_... --agent-run-id agent_run_123
pnpm cli examples materialize-artifact-workflow --run-id local-demo
pnpm cli examples cleanup-artifact-workflow --receipt-json '<receipt-data-json>'
pnpm cli api-keys create --config-id org_test --user-id user_123 --organization-id org_123 --name "Local smoke key"
pnpm cli api-keys list --config-id org_test --organization-id org_123
pnpm cli api-keys context --key org_test_...
pnpm cli api-keys revoke --config-id org_test --key-id key_123 --user-id user_123
```

Use `--direct` to target `HARNESS_API_DIRECT_URL` instead of the canonical
portless `HARNESS_API_URL`:

```bash
pnpm cli --direct health
```

Use `--api-url <url>` only for explicit diagnostics against a known API origin.

## Output

Command output is JSON by default. Do not add spinners, progress bars, colorized
human output, or interactive prompts to the default path.

When another tool needs to parse stdout directly, run the pnpm script in silent
mode so pnpm does not print lifecycle banners before the JSON:

```bash
pnpm --silent cli health
```

Successful commands use:

```json
{
  "ok": true,
  "command": "health",
  "target": "http://api.example.localhost:<portless-proxy-port>/health",
  "status": 200,
  "data": {
    "ok": true
  }
}
```

Failed commands preserve the API response body when one exists:

```json
{
  "ok": false,
  "command": "ready",
  "target": "http://api.example.localhost:<portless-proxy-port>/ready",
  "status": 503,
  "error": {
    "message": "Request failed.",
    "body": {
      "ok": false
    }
  }
}
```

Exit codes:

- `0`: the command succeeded.
- `1`: the command ran but the API, harness, or dependency check failed.
- `2`: reserved for future structured usage/config errors.

## Boundaries

The CLI should call the running API by default. Do not import database
repositories or app domain internals into `apps/cli`.

API key management is the exception: `api-keys create`, `api-keys list`, and
`api-keys revoke` call `packages/auth/server` locally so raw credential
management is not exposed as an unauthenticated HTTP surface. `api-keys context`
does call the running API and should be the first smoke test for a newly created
key.

Direct in-process API calls are acceptable in tests when the test is explicitly
covering CLI helper behavior. Runtime command behavior should exercise the same
HTTP boundary used by browser and agent workflows.

Send API keys with the `x-api-key` header only. Do not accept API keys in URL
paths, query strings, cookies, or request bodies.

## Harness CLI

The harness CLI uses Effect CLI for command definitions, help output,
subcommand parsing, flags, completions, and version handling.

Keep command handlers Effect-native and run them only from the CLI boundary.
Prefer typed flags and arguments from `effect/unstable/cli` over manual
`argv` parsing.

`pnpm harness exec` is intentionally a passthrough boundary for child
processes. Use `--` before child commands that contain flags:

```bash
pnpm harness exec -- pnpm --filter app dev:next
```

The passthrough preserves whether the current workspace lease came from the
canonical checkout path or an explicit operator `HARNESS_WORKSPACE`. This lets
nested repository commands reuse an implicit lease without treating the
generated workspace value as a new override. A changed operator value remains
explicit and fails closed under the normal migration contract.

### Project rename

Use the harness command for project identity changes:

```bash
pnpm rename "Acme Platform" --dry-run
pnpm rename "Acme Platform"
pnpm rename "Acme Platform" --check
```

The root alias delegates to `pnpm harness rename`. The command emits JSON in
every mode. `--dry-run` reports the plan without writing. `--check` returns a
non-zero exit code and emits `ok: false` while tracked identity changes remain.
A normal run writes only safe Git-tracked UTF-8 files, never follows tracked
symbolic links, and is idempotent when repeated with the same normalized name. See
[`project-rename.md`](./project-rename.md) for the changed/skipped/unresolved
contract and the intentionally deferred `@repo/*` scope rename.

`pnpm harness setup` may print advisory warnings, such as a missing root
`.env.local` while the built-in `HARNESS_POSTGRES_URL` fallback is in use.
`pnpm harness db setup` should keep failure output redacted and actionable; for
unreachable Postgres it prints the attempted redacted URL plus recommended
fixes instead of a bare driver error.

Use `pnpm harness bootstrap-env` to copy the tracked root `.env.example` to
`.env.local` without overwriting existing operator values. It uses the same
private atomic file boundary as `pnpm codex:setup`, repairs an existing target
to mode `0600`, and accepts `--force` only when replacement is intentional.

### Resource lease migration

Normal setup refuses to silently change an existing worktree identity or move
ports outside their configured ranges. After deliberately changing
`HARNESS_WORKSPACE` or service port ranges, stop the prior services and run:

```bash
pnpm dev:cleanup
pnpm --silent harness resources migrate
```

If the identity or ranges already changed, temporarily restore their prior
values for `pnpm dev:cleanup`, then reapply the new values before migration. The command
holds the machine resource-registry lock, rejects live-worktree identity
collisions and listening incumbent ports, replaces only the current canonical
checkout's lease, and rewrites generated runtime env and manifest files. Its
stdout is redacted JSON containing `changed`, old/new lease ids, exact ports,
workspace identity, and inspectable paths. Repeating it with the same requested
identity and ranges returns `changed: false` while still repairing generated
runtime state.

The migration write order is interruption-safe: the private pointer is retired,
the machine registry is replaced atomically, and the new private pointer is
written last. A missing pointer is recoverable on the next setup or migration;
two present but mismatched records remain a hard error.

### Local CI signoff

The harness owns the safe wrapper around the pinned `gh-signoff` extension:

```bash
pnpm signoff:setup
pnpm signoff:setup --check
pnpm signoff:ci
pnpm signoff:status
```

These root aliases delegate to `pnpm harness signoff ...` and emit a JSON
report with a stable command name, result, extension identity, and failure code.
`signoff:ci` streams the canonical `pnpm ci:pr` and publication command output
before its final JSON report. It has no force or skip-check flag. Read
[`signoff.md`](./signoff.md) before changing preflight, pinning, publication,
or cloud parity behavior.

## Adding Commands

When adding a command:

- Put shared HTTP behavior in `apps/cli/src/api-client.ts`.
- Reuse request and response contract types from `@repo/api-client`; do not
  hand-maintain API response shapes in CLI code.
- Put the command handler in `apps/cli/src/commands.ts` and return a
  `CliResult`.
- Register the public command in the relevant `apps/cli/src/program/*` module;
  wire a new registration module through `apps/cli/src/create-program.ts`.
- Keep product commands under an owner-mapped namespace in
  `apps/cli/src/command-catalog.ts`. The action checker derives registered leaf
  paths from the Commander graph, including nested command groups, and fails on
  unclassified namespaces.
- Add handler tests plus at least one entrypoint parsing test when command
  options are involved.
- Keep runtime behavior API-first unless the command is explicitly a local
  harness diagnostic.

## Workspace Smoke Commands

`workspaces` is the first app-owned domain exposed through the CLI. These
commands intentionally call the running API, so they verify API key auth,
request validation, domain authorization, persistence, and response formatting
on the same path an agent or browser workflow will use.

Use `workspaces update --clear-description` to set `description` to `null`. The
update command fails before the HTTP request when no fields are provided or when
both `--description` and `--clear-description` are passed.

## Integration Tests

`pnpm --filter cli test:int` runs the CLI integration smoke path against the
running harness API. The test uses the harness-generated direct API URL through
the CLI `--direct` flag so it remains independent of Portless routing and of
certificate trust when HTTPS is explicitly enabled. Prepare the current
worktree first:

```bash
pnpm runtime:setup
pnpm db:setup
pnpm dev
pnpm --filter cli test:int
```

The test uses harness-managed API URLs and creates local test credentials
through the auth package during setup. Runtime CLI commands still exercise the
HTTP API boundary and return JSON.

## Document Smoke Commands

`documents` exposes the package-backed document API lifecycle through the same
API-first CLI boundary. These commands are intentionally thin wrappers over the
generated OpenAPI operation types.

Core pasted-text lifecycle:

- `documents create`
- `documents create-text-version`
- `documents parse-text-version`
- `documents list-chunks`

Upload-backed text lifecycle:

- `documents reserve-text-upload`
- `documents create-uploaded-text-version`
- `documents finalize-uploaded-text-version`
- `documents parse-uploaded-text-version`

The pasted-text parse command requires the same `--content-text` used to create
the version because document versions store checksums and metadata, not raw
source content.

## Connector Smoke Commands

`connectors` exposes the package-backed connector API lifecycle through the same
API-first CLI boundary. These commands intentionally use the deterministic
`mock` provider first so agents can prove connection creation, health, cursor
sync, resource listing, artifact fetches, and storage/document materialization
without browser automation or live provider credentials. The same commands can
target `google_drive` once a connection references a valid Better Auth Google
account; live Drive checks remain opt-in and are not part of default smoke
coverage.

Core mock-provider lifecycle:

- `connectors connections create`
- `connectors connections list`
- `connectors connections get`
- `connectors connections health-check`
- `connectors sync start`
- `connectors resources list`
- `connectors artifacts fetch`
- `connectors artifacts materialize`

Fetched mock artifacts return metadata plus fixture text in the API response.
Materialization writes the fetched artifact to organization storage and creates
a connector-backed document version. Evidence citation attachment remains a
separate `@repo/evidence` composition step.

## Example Materializer Commands

`examples materialize-artifact-workflow` is a local/development-only seed
consumer for the resolved `@repo/examples` artifact-workflow shape. It loads the
source `ResolvedExample`, calls the explicit `@repo/examples/local` adapter,
writes a coherent organization, workspace, document, evidence, export, chat,
and agent graph, then prints a JSON receipt whose cleanup projection is derived
from the materialized resolved graph.

Run it through the root convenience script after `pnpm runtime:setup` and
`pnpm db:setup`:

```bash
pnpm examples:materialize --run-id local-demo
```

Cleanup consumes that emitted receipt rather than inferring resources from a
run id. Capture the command's `.data` object and pass it back as JSON:

```bash
receipt=$(pnpm --silent examples:materialize --run-id local-demo)
receipt_data=$(printf '%s' "$receipt" | jq -c '.data')
pnpm examples:cleanup --receipt-json "$receipt_data"
```

Cleanup validates the same local/development target, checks the receipt's
deterministic run identity and resource ownership, sorts cleanup hints by their
declared order and resource key,
and returns `deleted`, `skipped`, and `failed` arrays. Running the same cleanup
again is safe: already absent resources are reported as skipped. A partial
failure returns a non-zero CLI result with the cleanup summary in `data`.

The materializer projection is bounded to 128 resources, 128 cleanup hints,
512 characters per string field, and 32 KiB of serialized data. The complete
CLI receipt is capped at 40 KiB. Cleanup rejects oversized input before parsing
JSON or loading the database client.

Both commands refuse `NODE_ENV=production`, `VERCEL_ENV=preview`, or
`VERCEL_ENV=production`. The package root remains the importable example source;
`@repo/examples/local` owns guarded adapter mechanics, while the CLI/root
scripts own operator input, receipt JSON, output, and exit status.

## Evidence Smoke Commands

`evidence` exposes the claim and citation lifecycle through the same API-first
CLI boundary.

Commands:

- `evidence create-claim`
- `evidence list-claims`
- `evidence get-claim`
- `evidence get-claim-bundle`
- `evidence attach-citation`
- `evidence list-citations`
- `evidence update-support-status`

Use `--source-resource-type` and `--source-resource-id` together when creating
claims for a product-owned object. `attach-citation` requires the cited document,
version, and chunk ids, with `--document-source-span-id` optional when a source
span is known.

## Export Smoke Commands

`exports` exposes the generic export artifact lifecycle through the same
API-first CLI boundary.

Commands:

- `exports create`
- `exports list`
- `exports get`
- `exports complete`
- `exports fail`

Use `--format markdown` with `--body` for Markdown exports. Use `--format json`
with `--input-json` for JSON exports. `complete` and `fail` are harness/testing
rails for explicit lifecycle transitions and should not be treated as broad
export administration behavior.

## Chat Smoke Commands

`chats` exposes the durable chat transcript and stream lifecycle through the
same API-first CLI boundary.

Commands:

- `chats create`
- `chats list`
- `chats get`
- `chats archive`
- `chats add-participant`
- `chats post-message`
- `chats list-messages`
- `chats attach-resource`
- `chats record-citation`
- `chats start-stream`
- `chats complete-stream`
- `chats fail-stream`
- `chats cancel-stream`

Use `--parts-json` with a non-empty message part array for `post-message`.
Optional `--metadata-json` flags must be JSON objects so the CLI stays aligned
with the generated OpenAPI request contract.

## Agent Smoke Commands

`agents` exposes the durable delegated-work ledger through the same API-first
CLI boundary. These commands cover profile creation, run lifecycle transitions,
step and tool call recording, approval flow, and artifact linking without
importing `@repo/agents` internals into the CLI.

Commands:

- `agents create-profile`
- `agents start-run`
- `agents list-runs`
- `agents get-run`
- `agents record-step`
- `agents record-tool-invocation`
- `agents request-approval`
- `agents request-tool-approval`
- `agents resolve-approval`
- `agents record-artifact`
- `agents complete-run`
- `agents fail-run`
- `agents cancel-run`

Use repeated `--allowed-tool-id` and `--permission` flags when starting a run to
snapshot tool and permission policy. JSON option flags accept API-shaped values
and preserve API validation errors in the default JSON failure output. Use
`--approval-required true` or `--approval-required false` when recording dynamic
tool invocations that need an explicit approval decision.

`agents list-runs` returns `runs`, a truthful filtered `total`, and
`nextCursor`. Pass a non-null `nextCursor` back through `--cursor` to continue;
null is the only end-of-collection signal. Treat the cursor as opaque. It is
bound to the organization, workspace, status filter, and sort contract, but not
to `--limit`, so a later page may use a different positive limit.
