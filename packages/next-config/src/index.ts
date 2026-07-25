import type { NextConfig } from "next"

export const browserSecurityHeaders = {
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "permissions-policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
} as const

export type CreateContentSecurityPolicyOptions = {
  readonly hasGoogleAnalytics?: boolean
  readonly hasVercelToolbar?: boolean
  readonly isDevelopment?: boolean
  readonly nonce: string
}

/**
 * Builds the per-response CSP used by the Next.js proxy. The nonce lets Next
 * authorize its own inline runtime scripts without enabling unsafe inline
 * scripts. Inline style attributes remain allowed because the shared component
 * library uses them for CSS variables and runtime dimensions.
 */
export function createContentSecurityPolicy({
  hasGoogleAnalytics = false,
  hasVercelToolbar = false,
  isDevelopment = false,
  nonce,
}: CreateContentSecurityPolicyOptions): string {
  const scriptSources = ["'self'", `'nonce-${nonce}'`]
  const connectSources = ["'self'", "https://vitals.vercel-insights.com"]
  const fontSources = ["'self'"]
  const frameSources = ["'self'"]
  const imageSources = ["'self'", "blob:", "data:"]
  // The toolbar injects inline styles and documents this narrowly scoped
  // exception as required. Script execution remains nonce-based.
  const styleSources = hasVercelToolbar
    ? ["'self'", "https://vercel.live", "'unsafe-inline'"]
    : ["'self'", `'nonce-${nonce}'`]

  if (isDevelopment) {
    // Turbopack's development runtime needs eval for source maps and HMR. This
    // is never present in deployed policies.
    scriptSources.push("'unsafe-eval'")
  }

  if (hasGoogleAnalytics) {
    scriptSources.push("https://www.googletagmanager.com")
    connectSources.push("https://www.google-analytics.com", "https://region1.google-analytics.com")
    imageSources.push("https://www.google-analytics.com")
  }

  if (hasVercelToolbar) {
    scriptSources.push("https://vercel.live")
    connectSources.push("https://vercel.live", "wss://ws-us3.pusher.com")
    fontSources.push("https://vercel.live", "https://assets.vercel.com")
    frameSources.push("https://vercel.live")
    imageSources.push("https://vercel.live", "https://vercel.com")
  }

  return [
    "base-uri 'self'",
    "default-src 'self'",
    `font-src ${fontSources.join(" ")}`,
    "form-action 'self'",
    "frame-ancestors 'none'",
    `frame-src ${frameSources.join(" ")}`,
    `connect-src ${connectSources.join(" ")}`,
    `img-src ${imageSources.join(" ")}`,
    "manifest-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    `script-src ${scriptSources.join(" ")}`,
    `style-src ${styleSources.join(" ")}`,
    "style-src-attr 'unsafe-inline'",
    "worker-src 'self' blob:",
  ].join("; ")
}

export function createRequestId(): string {
  return `browser-${crypto.randomUUID()}`
}

export function isRequestId(value: string | null): value is string {
  return value !== null && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)
}

export const defaultTranspilePackages = [
  "@repo/analytics",
  "@repo/feature-flags",
  "@repo/seo",
  "@repo/ui",
] as const

export type CreateNextConfigOptions = {
  readonly rewrites?: NextConfig["rewrites"]
  readonly standalone?: {
    readonly outputFileTracingRoot: string
  }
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
    ...(options.standalone
      ? {
          output: "standalone",
          outputFileTracingRoot: options.standalone.outputFileTracingRoot,
        }
      : {}),
    ...(options.rewrites
      ? {
          rewrites: options.rewrites,
        }
      : {}),
  }
}

export const config = createNextConfig()
