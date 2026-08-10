# Product Authentication Standard

Better Auth owns browser sessions, users, organizations, memberships, and API
keys through `packages/auth`. Product packages and API modules receive a
normalized actor; they do not inspect credentials or Better Auth records
directly.

## Product Actor

`ProductActorContext` is the shared identity contract for authenticated product
behavior:

- `ApiKeyActorContext` identifies an integration by API key id, configuration,
  environment, optional organization, and verified key permissions.
- `UserActorContext` identifies a browser user by stable user id, active
  organization id, membership id and role, and role-derived permissions.

The browser actor deliberately excludes the Better Auth session id, session
token, cookie value, and other credential material. Use `getProductActorId`
when durable audit history needs the stable identity behind either actor type.

Product services should translate the shared actor into their local access
actor at the adapter boundary. They should not accept raw headers, cookies, or
session records.

API adapters reuse the exhaustive `createProductActorAccessAuthorization` from
`packages/api/src/access-authorization.ts` for browser-user and API-key identity
conversion. The adapter preserves nullable API-key organization scope so
`@repo/access` owns denial for an unscoped key, emits only stable identity and
scope fields, and delegates deterministic permission-map normalization to
`@repo/access.createAccessPermissionGrants`. Domain-specific grant extensions
and package-specific resource or workspace readers remain explicit beside the
product adapter that owns those policy and lookup facts.

## Browser Session Resolution

`@repo/auth/session-policy` is the runtime-free browser policy boundary. It
exports `resolveSessionActorEffect`, the structural `SessionAuthApi` and
`SessionMembershipReader` ports, the typed session failures, and the relevant
product-actor types. Standalone consumers and tests may import this entry point
with auth, database, and email environment absent and inject their own readers.
It does not initialize Better Auth, load the database client, or open a
provider connection.

Use `resolveSessionActor` from `@repo/auth/server` at a framework boundary. The
server entry point composes the same policy with live Better Auth and
database-backed membership readers. The resolver:

1. accepts only the request cookie credential, rejects values above 16 KiB,
   and constructs the `Headers` object for Better Auth's `getSession` API;
2. requires a valid user and session with an active organization;
3. optionally asserts that a requested organization matches the active
   organization before product behavior runs;
4. loads the exact organization membership from the Better Auth-owned member
   table;
5. derives product permissions from the membership role; and
6. returns a stable `UserActorContext` without session secrets.

Keep raw cookie parsing, credential validation, header construction, and Better
Auth table knowledge inside `packages/auth`. API middleware may copy the
unparsed cookie header into the resolver input, but must not forward unrelated
request headers. Do not infer organization access from the active-organization
session field alone; the membership read is the durable authorization boundary.

The default roles are:

- `owner`: full organization, membership, invitation, API key, and workspace
  access;
- `admin`: organization and membership administration, invitation and API key
  management, and full workspace access;
- `member`: organization and membership reads plus workspace reads.

Comma-separated custom-role assignments combine their known grants. Unknown
roles add no permissions and therefore fail closed.

Tests that need a real owner, admin, member, and authenticated outsider should
use the ephemeral `createReferenceOrganizationScenarioForTesting` boundary from
`@repo/auth/testing`. Its scoped identity, lazy-session, credential-handling,
and cleanup contract is documented in
[`reference-organization.md`](./reference-organization.md). It is a test
fixture, not a persistent development account or production auth path.

## API Middleware

Use `requireSessionActor` for browser-only routes and `requireProductActor` for
product routes that support both browser sessions and API keys. The workspaces
API is the reference dual-auth adapter. API-key-only integration routes may
continue to use `requireApiKey`.

Credential selection is deterministic:

- when an `x-api-key` header is present, including an empty value, the request
  follows the API key path and never falls through to a browser session;
- without that header, the request follows the browser session path.

This prevents a malformed or revoked integration credential from silently
inheriting the privileges of a browser cookie sent on the same request.

The OpenAPI document represents dual-auth routes as an `ApiKeyAuth` or
`BrowserSessionAuth` security choice. `BrowserSessionAuth` names the standard
Better Auth cookie for client documentation only. Runtime cookie-name and
secure-prefix handling remain Better Auth's responsibility.

`GET /identity/session/context` is the narrow diagnostic endpoint for a valid
browser actor. Its optional `organizationId` query asserts the active tenant.
It never returns a cookie, session token, or session id.

## Application Shell Context

Use `resolveApplicationSessionContext` from `@repo/auth/server` when a server
application boundary needs the signed-in account plus its organization choices.
The resolver returns only Better Auth's signed-in user fields, organizations
listed for that user, and the normalized active membership actor. An account
with no active organization remains authenticated but has a null actor. When a
session names an active organization that is no longer in the authorized list,
the resolver also returns a null actor and active organization so the account
can select one of its remaining authorized organizations without exposing
protected context.

`GET /identity/session/application-context` exposes that server-owned shape to
the product app. The app forwards only its request cookie and does not render
protected shell content until the response includes a validated active actor.
Unauthenticated, stale-membership, empty-organization, and unexpected failure
outcomes have separate UI states. A signed-in account with no organizations
receives the self-serve organization form instead of a protected application
shell.

The product app proxies `/api/auth/*` to the canonical API origin so Better
Auth session cookies remain first-party to the app in local worktrees and
deployments. Better Auth trusts the explicit app origin plus the branch and
custom-environment aliases supplied for the configured app project by Vercel's
related-project metadata. Incoming `Origin`, `Host`, and forwarding headers do
not expand that allowlist, and metadata for unrelated Vercel projects is
ignored. Organization selection calls Better Auth's
`/api/auth/organization/set-active` endpoint; Better Auth verifies membership
and persists `activeOrganizationId` on the session row in the worktree-isolated
database. The app then refreshes its server context. A stale persisted choice
returns to this same selection state with only the current authorized list. Do
not persist a second active-organization cookie or client-only organization
list.

The no-organization form submits the organization name and user-selected slug
through the same first-party `/api/auth/*` proxy to Better Auth's
`/organization/create` endpoint. Better Auth authenticates the session, rejects
duplicate slugs, assigns the creator its `owner` role, and makes the new
organization active before the app refreshes its server context. The app does
not create a second organization endpoint or optimistically invent membership
state. A network error or server failure leaves the client unable to know
whether Better Auth committed the organization, so the app treats that outcome
as indeterminate, refreshes the server-owned context, and tells the user to
confirm the refreshed state before retrying. Validation and authorization
failures remain local to the form.

Organization creation emits the required `organization.created` audit event
from the Better Auth organization hook after the organization and owner
membership are persisted. The audit event uses only the stable user and
organization ids. Better Auth then persists the new organization as active on
the session before the app refreshes into the protected shell. This boundary is
intentionally fail-loud but non-atomic: if required audit persistence fails,
the creation request fails and does not advance the active-organization session
state, although the preceding Better Auth organization and membership writes
may already exist. The user's refreshed organization selection can reconcile
that persisted state. Do not make creation audit best-effort.

Better Auth's global request limiter is explicitly enabled in every environment
and stores counters in the worktree-local Postgres `rate_limit` table. This
keeps enforcement consistent across serverless instances and local processes
instead of relying on per-process memory. Better Auth's endpoint-specific rules
still take precedence over the 100-request, 60-second baseline. HTTP requests
are rate limited; trusted server-side `auth.api` calls remain outside that
boundary as defined by Better Auth.

The API process edge resolves one trusted client identity before Hono or Better
Auth runs. It removes caller forwarding headers and internal identity headers,
then writes the normalized result to one repository-owned internal header.
Hono ingress limiting and Better Auth read only that normalized header. Missing
or malformed identity maps to the single non-routable `0.0.0.0` fallback bucket
instead of becoming a caller-selected value.

Vercel mode derives the normalized identity from Vercel's platform-overwritten
single-IP `x-vercel-forwarded-for` header. Direct self-hosted and local modes do
not trust any forwarding header; the Nitro/srvx process edge uses the transport
peer. IPv4-mapped IPv6 addresses and equivalent IPv6 spellings are normalized
before bucketing. A future trusted-proxy mode must identify trusted proxy peers
and define header overwrite behavior explicitly. Configuring a header name is
not, by itself, a trust boundary.

The default browser entry flow uses Better Auth email and password credentials.
`/sign-in` and `/sign-up` post to a same-origin app route that requires the
browser `Origin` to match either the actual request-target origin or the
explicitly configured canonical app origin. The canonical-origin allowance is
only for trusted local reverse proxies that present an internal request URL;
it does not trust caller-controlled forwarding metadata. The route therefore
supports the app's Vercel preview aliases without accepting a foreign origin.
It forwards that validated origin and the credential body once to the canonical Better Auth API, copies
only Better Auth's session cookie, and redirects on the same validated origin
to the server-rendered application context. The adapter receives a
runtime-resolved client identity rather than discovering a forwarding header
inside the API-header helper. On Vercel it signs the platform-owned single IP
with the shared server-only ingress identity secret. In direct self-hosted mode
the Next.js request API does not expose a trustworthy transport peer, so the
adapter signs no browser identity and the API safely uses the app container's
transport peer as a shared bucket. The API verifies any short-lived signature
at its process edge and strips the signed payload before Hono and Better Auth.
The adapter never copies caller forwarding chains, authorization, API-key
headers, or unrelated request metadata.

Better Auth keeps origin and CSRF checks enabled, accepts only explicit
harness-generated origins locally and the explicit app origin in self-hosted
mode, and derives cookie security from the static `BETTER_AUTH_URL`: HTTP
origins receive host-only non-`Secure` cookies, while HTTPS origins receive
`Secure` cookies. Forwarded protocol metadata cannot change the base URL or
cookie policy. API and product-app HSTS follow their static configured URLs:
configured HTTPS origins emit it, configured HTTP origins do not, and forwarded
protocol metadata cannot change either decision.
Credentials never enter a URL, client
storage, application props, or error messages. Open account creation is
intentional for the product-neutral template; new accounts enter the
no-organization state and can create their first organization from there.
Organization invitations support both
existing and new accounts: signed-out recipients may sign in or create an
account with the invited email address, and both paths preserve the validated
same-origin invitation return path through successful authentication and
retryable failures. Better Auth remains responsible for matching the signed-in
email to the invitation before creating membership. The template explicitly
permits invitation acceptance without separately verified email because the
default opaque invitation ID delivered to that mailbox and the exact
session-email match together prove ownership. Do not retain that setting if
invitation IDs become predictable or appear outside their recipient's private
delivery. Passwords are 8 to 128 characters, stay out of client storage and
application logs, and use Better Auth's credential hashing. Email verification
and password recovery are not enabled until the email-delivery boundary owns
those messages; the UI must not claim that either flow exists.

## Organization Invitation Delivery

Better Auth owns invitation persistence and invokes the organization invitation
email callback. The auth adapter validates that the callback's organization,
inviter, invitee email, role, pending status, and expiration agree with the
persisted invitation before any provider call. It constructs the acceptance URL
only from `NEXT_PUBLIC_APP_URL` and the fixed `/accept-invitation` path; request
headers and caller-provided redirect URLs cannot change the target origin. The
link remains HTTPS-only on Vercel. The local harness and an explicit
`DEPLOYMENT_RUNTIME=self-hosted` runtime may use their configured HTTP app
origin; the sender still constructs the link only from `NEXT_PUBLIC_APP_URL`
and never from request metadata.

`@repo/email` renders and sends the message. Development defaults to
process-local capture, while hosted Resend delivery requires the explicit
`EMAIL_DELIVERY_MODE=resend` selection plus `RESEND_API_KEY` and `RESEND_FROM`.
Provider errors propagate through the Better Auth request boundary so callers
cannot mistake a failed send for successful delivery. Errors, receipts, logs,
and audit metadata must not contain the invitation id, acceptance URL, rendered
body, or recipient email.

The product app owns `/accept-invitation` as the browser entry point. It keeps
the invitation id in the link and a hidden form field, requires a resolved
signed-in application session before offering acceptance, and preserves the
same relative path through sign-in. Its same-origin POST adapter forwards only
the browser cookie and the invitation id to Better Auth's
`/organization/accept-invitation` endpoint, then copies back only Better Auth's
session cookie. Better Auth remains responsible for expiration, pending status,
recipient-email matching, membership creation, and active-organization state.
The app renders separate invalid-link, signed-out, rejected, and unavailable
states without exposing provider or persistence details.

## Account And Organization Settings

The product app owns `/settings` as the product-neutral account and active
organization profile surface. It loads the same server-owned application
context as the shell and submits supported changes through the app's
same-origin `/api/auth/*` proxy. Better Auth remains the source of truth and
performs the user update, organization membership check, role permission check,
and organization update. The UI does not maintain a second profile store.

The profile fields are the account display name and active organization name.
Email, profile-image, organization-slug, and organization-logo values are shown
from Better Auth but remain read-only until their verification, external-link,
or upload lifecycles have an explicit owner. The same settings page composes
the separate auth-owned organization API-key surface documented in
[`api-keys.md`](./api-keys.md); billing management remains a separate product
surface.

The same page exposes an active-organization member roster to every member.
Invitation history and invitation, role-update, cancellation, and removal
controls are rendered only from the normalized actor's real permissions;
Better Auth independently checks the membership and permission on every
mutation. The server page follows Better Auth's paginated member list through
its reported total, reads the bounded invitation list, and refreshes both after
successful changes, so the UI does not maintain a second membership store or
optimistically claim an unknown provider result. Pending invitations are shown
with their persisted role, creation, expiration, and status. Invitation dates
use UTC as the stable server/browser display timezone. An expired pending
invitation is displayed as expired, while accepted, rejected, and canceled
records retain their real lifecycle status.

Invitation ids are acceptance capabilities and must not enter settings props,
HTML, mutation bodies, logs, errors, or audit metadata. Before rendering, the
server replaces each id with a namespaced SHA-256 management reference. The
same-origin mutation adapter resolves that reference against the authenticated
active organization's current invitation list and passes the raw id only to
Better Auth. Mutation responses are reduced to a success marker or stable
authorization, validation, and unavailable outcomes; Better Auth response
bodies are not forwarded to the browser.

Organization profile changes emit the required
`organization.profile.updated` audit event from the Better Auth organization
hook. The event is organization-scoped and records only the stable user and
organization ids. Better Auth completes its organization update before the
post-update hook runs, so this boundary is intentionally fail-loud but not
atomic: an audit failure returns an unavailable outcome that tells the user to
refresh and confirm the persisted state. Do not silently make the audit
best-effort. If organization profile mutation grows beyond this single Better
Auth-owned row, replace this documented boundary with one authoritative
transaction owned by `packages/auth`.

Membership and invitation mutations emit organization-scoped
`organization.invitation.sent`, `organization.invitation.canceled`,
`organization.invitation.accepted`, `organization.member.role.updated`, and
`organization.member.removed` audit actions. Successful member events identify
the member record; successful invitation events use only the one-way management
reference. Denied mutations identify the active organization rather than an
unverified target, and invitation delivery failures emit a failed sent event
without recipient or invitation secrets. These hooks share the same documented
fail-loud, non-atomic Better Auth boundary as profile changes.

Members can view the active organization profile but cannot edit it. The UI
disables the control from the actor's real permissions, while Better Auth
independently rejects a forged update request. Account and organization forms
preserve unsaved values through validation, authorization, and provider
failures; only a successful provider response advances their saved baseline.

## Failure Contract

Session resolution fails through typed auth errors. The API boundary maps them
to stable wire errors:

| Auth condition | API status | API code |
| --- | ---: | --- |
| absent or invalid session | 401 | `SESSION_UNAUTHENTICATED` |
| no active organization | 403 | `SESSION_ORGANIZATION_REQUIRED` |
| active organization differs from target | 403 | `SESSION_ORGANIZATION_MISMATCH` |
| membership missing or inconsistent | 403 | `SESSION_MEMBERSHIP_INACTIVE` |
| role lacks a required grant | 403 | `SESSION_PERMISSION_DENIED` |
| unexpected auth or persistence failure | 500 | `SESSION_RESOLUTION_FAILED` |

Organization mismatch and missing permissions must be rejected before product
persistence or other durable behavior runs.

## Verification

Run the focused auth and adapter coverage with:

```bash
pnpm --filter @repo/access test:unit
pnpm --filter @repo/auth test:unit
pnpm --filter @repo/auth test:int
pnpm --filter @repo/api test:unit
pnpm --filter app test:unit
pnpm --filter app test:e2e
```

The auth integration suite creates a real Better Auth session and organization
membership in the worktree database, signs the session cookie through Better
Auth, and resolves it through the production server boundary. The API tests
prove representative browser allow/deny behavior, API key compatibility, and
pre-persistence organization rejection.
