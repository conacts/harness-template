export type PostHogRewrite = {
  destination: string
  source: string
}

type PostHogProxyOptions = {
  path?: string
}

const postHogHosts = {
  assets: "https://us-assets.i.posthog.com",
  ingest: "https://us.i.posthog.com",
}

export function createPostHogProxyRewrites(options: PostHogProxyOptions = {}): PostHogRewrite[] {
  const path = options.path ?? "/ingest"

  return [
    {
      source: `${path}/static/:path*`,
      destination: `${postHogHosts.assets}/static/:path*`,
    },
    {
      source: `${path}/array/:path*`,
      destination: `${postHogHosts.assets}/array/:path*`,
    },
    {
      source: `${path}/:path*`,
      destination: `${postHogHosts.ingest}/:path*`,
    },
  ]
}
