export type PostHogRegion = "eu" | "us"

export type PostHogRewrite = {
  destination: string
  source: string
}

type PostHogProxyOptions = {
  path?: string
  region?: PostHogRegion
}

const regionHosts = {
  eu: {
    assets: "https://eu-assets.i.posthog.com",
    ingest: "https://eu.i.posthog.com",
  },
  us: {
    assets: "https://us-assets.i.posthog.com",
    ingest: "https://us.i.posthog.com",
  },
} satisfies Record<PostHogRegion, { assets: string; ingest: string }>

export function createPostHogProxyRewrites(options: PostHogProxyOptions = {}): PostHogRewrite[] {
  const path = options.path ?? "/ingest"
  const hosts = regionHosts[options.region ?? "us"]

  return [
    {
      source: `${path}/static/:path*`,
      destination: `${hosts.assets}/static/:path*`,
    },
    {
      source: `${path}/array/:path*`,
      destination: `${hosts.assets}/array/:path*`,
    },
    {
      source: `${path}/:path*`,
      destination: `${hosts.ingest}/:path*`,
    },
  ]
}

export function getPostHogRegionForHost(host?: string): PostHogRegion {
  return host?.includes("eu.") ? "eu" : "us"
}
