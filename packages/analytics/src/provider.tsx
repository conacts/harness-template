import { GoogleAnalytics } from "@next/third-parties/google"
import { Analytics as VercelAnalytics } from "@vercel/analytics/react"
import type { ReactNode } from "react"

import { env } from "@repo/analytics/env"
import type { DeploymentRuntimeKind } from "@repo/deployment/runtime"

type AnalyticsProviderProps = {
  readonly children: ReactNode
  readonly runtime: DeploymentRuntimeKind
}

export function AnalyticsProvider({ children, runtime }: AnalyticsProviderProps) {
  return (
    <>
      {children}
      {runtime === "vercel" ? <VercelAnalytics /> : null}
      {env.NEXT_PUBLIC_GA_MEASUREMENT_ID !== undefined &&
      env.NEXT_PUBLIC_GA_MEASUREMENT_ID.length > 0 ? (
        <GoogleAnalytics gaId={env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
      ) : null}
    </>
  )
}
