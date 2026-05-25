import type { NextConfig } from "next"

export const defaultTranspilePackages = [
  "@repo/analytics",
  "@repo/feature-flags",
  "@repo/seo",
  "@repo/ui",
] as const

export type CreateNextConfigOptions = {
  readonly rewrites?: NextConfig["rewrites"]
  readonly transpilePackages?: readonly string[]
}

export function createNextConfig(options: CreateNextConfigOptions = {}): NextConfig {
  const transpilePackages = [
    ...new Set([...defaultTranspilePackages, ...(options.transpilePackages ?? [])]),
  ]

  return {
    devIndicators: false,
    skipTrailingSlashRedirect: true,
    transpilePackages,
    ...(options.rewrites
      ? {
          rewrites: options.rewrites,
        }
      : {}),
  }
}

export const config = createNextConfig()
