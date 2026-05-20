import { describe, expect, it } from "vitest"

import { config, createNextConfig, defaultTranspilePackages } from "./index.js"

describe("next config", () => {
  it("exports the shared baseline Next.js config", () => {
    expect(config).toEqual({
      skipTrailingSlashRedirect: true,
      transpilePackages: [...defaultTranspilePackages],
    })
  })

  it("creates fresh config objects with deduplicated transpile packages", () => {
    const firstConfig = createNextConfig({
      transpilePackages: ["@repo/ui", "@repo/email"],
    })
    const secondConfig = createNextConfig()

    expect(firstConfig.transpilePackages).toEqual([
      "@repo/analytics",
      "@repo/seo",
      "@repo/ui",
      "@repo/email",
    ])
    expect(firstConfig.transpilePackages).not.toBe(secondConfig.transpilePackages)
    expect(secondConfig.transpilePackages).toEqual([...defaultTranspilePackages])
  })

  it("attaches app-owned rewrites when provided", async () => {
    const rewrites = async () => [
      {
        destination: "https://example.com/:path*",
        source: "/proxy/:path*",
      },
    ]
    const nextConfig = createNextConfig({
      rewrites,
    })

    await expect(nextConfig.rewrites?.()).resolves.toEqual([
      {
        destination: "https://example.com/:path*",
        source: "/proxy/:path*",
      },
    ])
  })
})
