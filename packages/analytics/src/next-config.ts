export type PostHogRewrite = {
  destination: string
  source: string
}

const DEFAULT_POSTHOG_UI_HOST = "https://us.posthog.com"

const POSTHOG_CLOUD_HOSTS: Record<
  string,
  {
    readonly assetsHost: string
    readonly ingestHost: string
  }
> = {
  "https://eu.posthog.com": {
    assetsHost: "https://eu-assets.i.posthog.com",
    ingestHost: "https://eu.i.posthog.com",
  },
  "https://us.posthog.com": {
    assetsHost: "https://us-assets.i.posthog.com",
    ingestHost: "https://us.i.posthog.com",
  },
}

type PostHogProxyOptions = {
  path?: string
  postHogHost?: string
}

export type ResolvedPostHogHosts = {
  readonly assetsHost: string
  readonly ingestHost: string
  readonly uiHost: string
}

export function resolvePostHogHosts(postHogHost = DEFAULT_POSTHOG_UI_HOST): ResolvedPostHogHosts {
  const uiHost = normalizePostHogHost(postHogHost)
  const cloudHosts = POSTHOG_CLOUD_HOSTS[uiHost]

  if (cloudHosts) {
    return {
      ...cloudHosts,
      uiHost,
    }
  }

  return {
    assetsHost: uiHost,
    ingestHost: uiHost,
    uiHost,
  }
}

export function resolvePostHogIngestHost(postHogHost?: string): string {
  return resolvePostHogHosts(postHogHost).ingestHost
}

export function createPostHogProxyRewrites(options: PostHogProxyOptions = {}): PostHogRewrite[] {
  const path = options.path ?? "/ingest"
  const postHogHosts = resolvePostHogHosts(options.postHogHost)

  return [
    {
      source: `${path}/static/:path*`,
      destination: `${postHogHosts.assetsHost}/static/:path*`,
    },
    {
      source: `${path}/array/:path*`,
      destination: `${postHogHosts.assetsHost}/array/:path*`,
    },
    {
      source: `${path}/:path*`,
      destination: `${postHogHosts.ingestHost}/:path*`,
    },
  ]
}

function normalizePostHogHost(postHogHost: string): string {
  return new URL(postHogHost).origin
}
