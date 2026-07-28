# `@repo/feature-flags`

Feature flag definitions for Next.js apps in this repository.

This package follows the Next Forge shape while keeping the template boundary
small:

- define repository-composed flags in `src/index.ts`,
- create providerless reusable boolean flags with `createFlag`,
- select server-side PostHog decisions explicitly through
  `@repo/feature-flags/adapters/posthog`,
- expose flag metadata through `@repo/feature-flags/access`,
- enable the Vercel Toolbar with `@repo/feature-flags/components/toolbar`,
- wrap Next.js config with `@repo/feature-flags/lib/toolbar`.

`@repo/feature-flags/lib/create-flag` is the providerless core. Importing it and
deciding a default flag does not import `@repo/analytics/server`, load
`posthog-node`, or validate PostHog environment. Pass an explicit Flags SDK
adapter when an application wants provider decisions:

```ts
import { postHogFeatureFlagAdapter } from "@repo/feature-flags/adapters/posthog"
import { createFlag } from "@repo/feature-flags/lib/create-flag"

export const showBetaFeature = createFlag("show-beta-feature", {
  adapter: postHogFeatureFlagAdapter,
})
```

The adapter subpath is the PostHog environment boundary. Selecting it loads the
optional `@repo/analytics/server` client and preserves configured PostHog
decisions; invalid configured analytics values fail during that explicit
import. `postHogFeatureFlagAdapter` is `undefined` when PostHog is not
configured, so passing it to `createFlag` retains the providerless default.
Applications that require PostHog rather than treating it as optional call
`requirePostHogFeatureFlagAdapter()`; it fails clearly when the project token is
missing. The repository-composed flags in the package root select the optional
adapter so existing zero-argument flag calls and Flags Explorer discovery stay
unchanged.

`FLAGS_SECRET` unlocks the Vercel Toolbar / Flags Explorer path. It must be 32
random bytes encoded as base64 or base64url. Generate it with:

```bash
node -e "console.log(crypto.randomBytes(32).toString('base64url'))"
```

Use the same `FLAGS_SECRET` for every app project that consumes feature flags
or exposes a Flags Explorer endpoint.

The web proxy uses the presence of this validated secret to enable only the CSP
origins required by the Vercel Toolbar. The toolbar component forwards the
per-request Next.js nonce to the injected script. Apps that render the toolbar
must therefore use the shared proxy CSP and dynamic document rendering.
