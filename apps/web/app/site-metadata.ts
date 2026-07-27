import type { WebSite, WithContext } from "@repo/seo/json-ld"
import { createMetadata } from "@repo/seo/metadata"
import type { Metadata } from "next"

const title = "Harness Template"
const description = "A TypeScript starter repository for agent-built applications."

export type WebPublicIdentity = {
  readonly metadata: Metadata
  readonly websiteJsonLd: WithContext<WebSite>
}

export function createWebPublicIdentity(webUrl: string | URL): WebPublicIdentity {
  const rootUrl = new URL("/", webUrl)

  return {
    metadata: createMetadata({
      title,
      description,
      site: {
        siteUrl: rootUrl,
      },
      alternates: {
        canonical: rootUrl,
      },
      openGraph: {
        url: rootUrl,
      },
    }),
    websiteJsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: title,
      description,
      url: rootUrl.toString(),
    },
  }
}
