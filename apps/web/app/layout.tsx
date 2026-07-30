import { Geist, Geist_Mono } from "next/font/google"
import { headers } from "next/headers"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AnalyticsProvider } from "@repo/analytics/provider"
import { Toolbar as FeatureFlagsToolbar } from "@repo/feature-flags/components/toolbar"
import { JsonLd } from "@repo/seo/json-ld"
import { cn } from "@repo/ui/lib/utils"

import { deploymentRuntime, env } from "../env"
import { createWebPublicIdentity } from "./site-metadata"

// The proxy supplies a fresh CSP nonce for every document response. Static
// prerendering would leave Next's inline bootstrap scripts with a build-time
// nonce, so this layout must render per request.
export const dynamic = "force-dynamic"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans-override" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

const publicIdentity = createWebPublicIdentity(env.NEXT_PUBLIC_WEB_URL)

export const metadata = publicIdentity.metadata

const websiteJsonLd = publicIdentity.websiteJsonLd

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>): Promise<React.JSX.Element> {
  const nonce = (await headers()).get("x-nonce")

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", geist.variable)}
    >
      <body>
        <JsonLd code={websiteJsonLd} />
        <AnalyticsProvider runtime={deploymentRuntime.kind}>
          <ThemeProvider nonce={nonce ?? undefined}>{children}</ThemeProvider>
        </AnalyticsProvider>
        <FeatureFlagsToolbar nonce={nonce ?? undefined} />
      </body>
    </html>
  )
}
