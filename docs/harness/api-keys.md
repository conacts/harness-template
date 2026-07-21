# API Key Standard

API keys are owned by Better Auth through `packages/auth`.

## Rules

- Use Better Auth's API Key plugin as the credential layer.
- Use `x-api-key` as the primary transport header.
- Do not accept keys in URLs, request bodies, cookies, or path parameters.
- Never log raw API keys.
- Only return the raw API key from creation commands. List, revoke, context,
  and verification flows must return sanitized key records.
- Keep `enableSessionForAPIKeys` disabled so API keys do not impersonate users.
- Downstream packages should receive normalized actor context, not raw headers.
- API-key-only Hono routes should use `requireApiKey` from `@repo/api` instead
  of reading auth headers directly. Product routes that also support browser
  sessions should use `requireProductActor`.
- Local bootstrap commands can call `packages/auth/server` directly. Do not add
  unauthenticated HTTP routes for creating or revoking credentials.

## Product Management Surface

Authenticated browser sessions manage active-organization credentials through
`GET /api-keys`, `POST /api-keys`, `PATCH /api-keys/{keyId}`, and
`POST /api-keys/{keyId}/revoke`. These routes use `requireSessionActor`; they
never accept an API key as authority to manage another API key. `packages/auth`
owns the Better Auth operation, organization scoping, permission checks,
validation, and required audit write. `packages/api` is only the
browser-session and OpenAPI adapter.

Better Auth disables its direct `/api/auth/api-key/create`,
`/api/auth/api-key/update`, `/api/auth/api-key/delete`,
`/api/auth/api-key/get`, `/api/auth/api-key/list`, and
`/api/auth/api-key/verify` endpoints. Browser API-key management must use the
product routes above, and first-party credential verification must use the
`x-api-key` middleware surface, so organization scoping, sanitized metadata,
settings updates, and required audit lifecycle cannot be bypassed. Other Better
Auth routes continue through the shared auth handler.

Authenticated product listing and ownership lookup forward only the browser
session cookie, bounded by the same 16 KiB limit as session resolution, to
Better Auth's `listApiKeys` and `getApiKey` server methods. Authorization,
API-key, origin, forwarding, and unrelated request headers are not forwarded.
The product service drains Better Auth's bounded 100-row pages for both
organization configurations before merging the result, so older keys remain
visible. Browser mutations additionally require an exact trusted application
`Origin` before session resolution or credential management runs.
This keeps organization RBAC, expired-key cleanup, metadata migration, and the
configured Better Auth storage backend authoritative. The sessionless local CLI
list command retains a database-backed operator path because Better Auth does not
provide a privileged server-only list operation; that path is not used by product
HTTP routes.

The settings UI supports only `org_live` and `org_test`. It requires an explicit
name, expiry of 1 through 365 days, and a non-empty permission grant. Product
issuance accepts only the canonical `organization`, `member`, and `workspace`
resource/action vocabulary exported by
`@repo/auth/organization-api-key-policy`. This client-safe entrypoint has no
server configuration dependencies, so the Next.js settings bundle consumes the
same constraints and normalization logic without pulling in Better Auth server
internals. The app and
API validate against that vocabulary, and the auth service validates again,
then trims, deduplicates, and sorts the grant before Better Auth receives it.
The auth package exports those name and expiration limits as the canonical
product constraints and passes the same values to Better Auth. Better Auth is
also configured explicitly to hash keys, prevent API-key-backed sessions, and
store 12 starting characters so the safe identifier extends beyond each fixed
environment prefix. Policy default lifetimes remain in seconds because the
installed Better Auth API Key runtime applies `defaultExpiresIn` with its
seconds-based date helper; DB-backed integration proof locks the resulting
calendar duration to prevent a declaration/runtime unit mismatch from silently
shortening or lengthening keys.
Workspace routes preflight the exact `workspace:read`, `workspace:create`,
`workspace:update`, or `workspace:delete` action, and the workspace service
rechecks that same domain permission. Selecting a workspace action does not
implicitly grant `organization:read` or `organization:write`; those grants stay
separate so a workspace-only key cannot cross into unrelated domains guarded by
organization-wide permissions. The same normalization applies when updating
permissions. Unselected workspace actions remain absent and are denied before
the workspace service runs. Members may list
sanitized metadata, while the `apiKey:create`, `apiKey:update`, and
`apiKey:delete` permissions restrict creation, update, and revocation to
administrators and owners.

Creation is the only response that includes the raw secret. The UI keeps it in
memory, requires copy acknowledgement before dismissal, and does not persist it
in browser storage. List, update, and revoke responses contain only name,
prefix, configuration, permissions, timestamps, and status. Update accepts one
or more of name, expiry, and permissions. It does not expose `enabled`; revoked
keys cannot be re-enabled through the product surface. Cross-organization
update and revoke attempts return not found.

Every Better Auth management response is checked against the requested key id,
configuration, owner type, and owner id before metadata is returned or audited.
Verification also requires the raw key prefix, requested configuration, and
verified record configuration to agree. Provider or adapter mismatches fail
closed as unavailable outcomes instead of becoming cross-organization metadata
or environment confusion.

The settings edit form initializes from sanitized key metadata and submits only
fields the user changed. Choosing a new expiry renews it from the time of the
update; leaving the expiry selector unchanged preserves the existing value.
Validation, authorization, and provider failures keep the edit form open with
its unsaved values so the user can correct or retry the mutation.

Successful creation, update, and revocation emit `api_key.created`,
`api_key.updated`, and `api_key.revoked`. Audit metadata is limited to
configuration id, expiry, permission count, prefix, and, for updates, the names
of changed fields. It must never include the raw key or key name. Better Auth
owns these credential mutations and does not expose a transaction hook shared
with the harness audit repository. The subsequent required audit write is
therefore deliberately fail-loud but non-atomic: failure returns a
refresh-to-confirm message rather than claiming the Better Auth mutation rolled
back.

## Configurations

The initial config IDs are:

- `org_live`: organization-owned production integration keys.
- `org_test`: organization-owned sandbox/test integration keys.
- `user_dev`: user-owned developer keys for local and temporary workflows.

The config determines owner type and environment. Do not infer those values from
loose metadata.

## Permissions

API key permissions use Better Auth's resource/action shape:

```ts
{
  organization: ["read"],
  member: ["read"]
}
```

Organization keys issued through the authenticated product settings surface
use this grant vocabulary:

- `organization`: `read`, `write`
- `member`: `read`
- `workspace`: `create`, `delete`, `read`, `update`

Keep this issuance vocabulary in the auth-owned organization API-key policy;
UI options and API request schemas must derive from it instead of declaring
independent strings.
Sessionless operator and test helpers may still create broader grants for
product domains whose action manifests require other resource/action pairs.

Organization members need Better Auth organization permissions to manage
organization-owned keys:

- `apiKey: ["create"]`
- `apiKey: ["read"]`
- `apiKey: ["update"]`
- `apiKey: ["delete"]`

Runtime API routes should separately check the verified key's own permissions
for the requested domain action.

## API Route Protection

Use the shared Hono middleware when adding protected first-party routes:

```ts
import { requireApiKey } from "@repo/api"

middleware: requireApiKey({
  configId: "org_test",
  permissions: {
    organization: ["read"],
  },
  verifyApiKey,
})
```

The middleware verifies the key through Better Auth, stores a normalized
`apiActor` context on the request, and returns first-party JSON errors for
missing, invalid, or under-permissioned keys.

For a dual-auth product route, use `requireProductActor` with the same API key
verification inputs plus the auth-owned browser-session resolver. If the
`x-api-key` header is present, the API key path is authoritative and never
falls through to a browser cookie. See [`auth.md`](./auth.md) for the shared
actor and browser-session contract.

## CLI Workflow

Use the CLI to create a local smoke-test key:

```bash
pnpm cli api-keys create \
  --config-id org_test \
  --user-id user_123 \
  --organization-id org_123 \
  --name "Local smoke key" \
  --permission organization:read \
  --permission member:read
```

Then prove the key works against the running API:

```bash
pnpm cli api-keys context --key org_test_...
```

Use `list` and `revoke` for local cleanup:

```bash
pnpm cli api-keys list --config-id org_test --organization-id org_123
pnpm cli api-keys revoke --config-id org_test --key-id key_123 --user-id user_123
```

## Schema

The canonical credential table is `apikey`. Better Auth stores the hashed key
there. Product-specific audit, profile, rotation, or usage tables can be added
later, but should not replace Better Auth verification.

The implementation intentionally does not add service accounts, usage rollups,
network restrictions, or rotation tables. Add those when there is a product
workflow that needs them.
