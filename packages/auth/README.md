# Auth

`@repo/auth` owns Better Auth configuration, product actor normalization,
organizations, memberships, sessions, API keys, and auth policy helpers.

## Browser session boundaries

Use `@repo/auth/session-policy` when a package, test, or standalone consumer
supplies its own session and membership readers:

```ts
import {
  resolveSessionActorEffect,
  type SessionAuthApi,
  type SessionMembershipReader,
} from "@repo/auth/session-policy"
```

This entry point is runtime-free. Importing it does not initialize Better Auth,
load the database client, validate auth or email environment variables, or
open provider connections. It exposes the existing typed session failures and
product-actor vocabulary so injected consumers use the same fail-closed policy
as the live application.

Use `@repo/auth/server` only at a live framework boundary:

```ts
import { resolveSessionActor } from "@repo/auth/server"
```

The server entry point composes the same session policy with Better Auth and
the Better Auth-owned membership table. It owns environment validation,
database-backed readers, raw cookie handling, and the throwing Promise adapter.
Neither boundary permits downstream packages to parse session cookies or read
Better Auth tables directly.

See [`../../docs/harness/auth.md`](../../docs/harness/auth.md) for the product
actor, browser session, API middleware, and verification contracts.
