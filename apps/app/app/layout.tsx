import { Geist, Geist_Mono } from "next/font/google"
import { cookies, headers } from "next/headers"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { appThemeCookieName, isAppThemePreference } from "@/lib/theme"
import { AnalyticsProvider } from "@repo/analytics/provider"
import { JsonLd, type SoftwareApplication, type WithContext } from "@repo/seo/json-ld"
import { createMetadata } from "@repo/seo/metadata"
import { TooltipProvider } from "@repo/ui/components/tooltip"
import { cn } from "@repo/ui/lib/utils"

import { deploymentRuntime } from "../env"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans-override" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata = createMetadata({
  title: "Harness App",
  description: "Application workspace for the harness template.",
})

const applicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Harness App",
  applicationCategory: "BusinessApplication",
  description: "Application workspace for the harness template.",
} satisfies WithContext<SoftwareApplication>

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>): Promise<React.JSX.Element> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()])
  const themePreference = cookieStore.get(appThemeCookieName)?.value
  const defaultTheme = isAppThemePreference(themePreference) ? themePreference : "system"
  const nonce = requestHeaders.get("x-nonce")

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", geist.variable)}
    >
      <body>
        <JsonLd code={applicationJsonLd} />
        <AnalyticsProvider runtime={deploymentRuntime.kind}>
          <ThemeProvider defaultTheme={defaultTheme} nonce={nonce ?? undefined}>
            <TooltipProvider>{children}</TooltipProvider>
          </ThemeProvider>
        </AnalyticsProvider>
      </body>
    </html>
  )
}
