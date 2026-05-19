# CLI Standard

`apps/cli` is the agent-facing smoke-test and interaction surface for the
current application.

## Commands

```bash
pnpm cli health
pnpm cli ready
pnpm cli identity
pnpm cli doctor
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

Successful commands use:

```json
{
  "ok": true,
  "command": "health",
  "target": "https://api.example.localhost/health",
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
  "target": "https://api.example.localhost/ready",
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

Direct in-process API calls are acceptable in tests when the test is explicitly
covering CLI helper behavior. Runtime command behavior should exercise the same
HTTP boundary used by browser and agent workflows.

Send API keys with the `x-api-key` header only. Do not accept API keys in URL
paths, query strings, cookies, or request bodies.

## Adding Commands

When adding a command:

- Put shared HTTP behavior in `apps/cli/src/api-client.ts`.
- Put the command handler in `apps/cli/src/commands.ts` and return a
  `CliResult`.
- Register the public command in `apps/cli/src/index.ts`.
- Add handler tests plus at least one entrypoint parsing test when command
  options are involved.
- Keep runtime behavior API-first unless the command is explicitly a local
  harness diagnostic.
