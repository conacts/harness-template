import { GoogleAnalytics } from "@next/third-parties/google"
import { Analytics as VercelAnalytics } from "@vercel/analytics/react"
import type { ReactNode } from "react"

import { env } from "@repo/analytics/env"

type AnalyticsProviderProps = {
  readonly children: ReactNode
}

export function AnalyticsProvider({ children }: AnalyticsProviderProps) {
  return (
    <>
      {children}
      <VercelAnalytics />
      {env.NEXT_PUBLIC_GA_MEASUREMENT_ID ? (
        <GoogleAnalytics gaId={env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
      ) : null}
    </>
  )
}
