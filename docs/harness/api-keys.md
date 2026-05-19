# API Key Standard

API keys are owned by Better Auth through `packages/auth`.

## Rules

- Use Better Auth's API Key plugin as the credential layer.
- Use `x-api-key` as the primary transport header.
- Do not accept keys in URLs, request bodies, cookies, or path parameters.
- Never log raw API keys.
- Keep `enableSessionForAPIKeys` disabled so API keys do not impersonate users.
- Downstream packages should receive normalized actor context, not raw headers.
- First-party Hono routes should use `requireApiKey` from `@repo/api` instead of
  reading auth headers directly.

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

## Schema

The canonical credential table is `apikey`. Better Auth stores the hashed key
there. Product-specific audit, profile, rotation, or usage tables can be added
later, but should not replace Better Auth verification.

The first implementation intentionally does not add service accounts, usage
rollups, network restrictions, or rotation tables. Add those when there is a
product workflow that needs them.
