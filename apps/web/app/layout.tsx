import { Geist, Geist_Mono } from "next/font/google"
import { headers } from "next/headers"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AnalyticsProvider } from "@repo/analytics/provider"
import { Toolbar as FeatureFlagsToolbar } from "@repo/feature-flags/components/toolbar"
import { JsonLd, type WebSite, type WithContext } from "@repo/seo/json-ld"
import { createMetadata } from "@repo/seo/metadata"
import { cn } from "@repo/ui/lib/utils"

// The proxy supplies a fresh CSP nonce for every document response. Static
// prerendering would leave Next's inline bootstrap scripts with a build-time
// nonce, so this layout must render per request.
export const dynamic = "force-dynamic"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans-override" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata = createMetadata({
  title: "Harness Template",
  description: "A TypeScript starter repository for agent-built applications.",
})

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Harness Template",
  description: "A TypeScript starter repository for agent-built applications.",
} satisfies WithContext<WebSite>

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
        <AnalyticsProvider>
          <ThemeProvider nonce={nonce ?? undefined}>{children}</ThemeProvider>
        </AnalyticsProvider>
        <FeatureFlagsToolbar nonce={nonce ?? undefined} />
      </body>
    </html>
  )
}
