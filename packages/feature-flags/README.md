# `@repo/feature-flags`

Feature flag definitions for Next.js apps in this repository.

This package follows the Next Forge shape while keeping the template boundary
small:

- define flags in `src/index.ts`,
- create reusable boolean flags with `createFlag`,
- expose flag metadata through `@repo/feature-flags/access`,
- enable the Vercel Toolbar with `@repo/feature-flags/components/toolbar`,
- wrap Next.js config with `@repo/feature-flags/lib/toolbar`.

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
