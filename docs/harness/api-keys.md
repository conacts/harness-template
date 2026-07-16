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

The first implementation intentionally does not add service accounts, usage
rollups, network restrictions, or rotation tables. Add those when there is a
product workflow that needs them.
