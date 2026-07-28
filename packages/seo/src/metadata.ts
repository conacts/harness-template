import merge from "lodash.merge"
import type { Metadata } from "next"

type SeoAuthor = {
  readonly name: string
  readonly url?: string | URL
}

export type SeoSiteConfig = {
  readonly applicationName: string
  readonly author?: SeoAuthor
  readonly locale?: string
  readonly publisher?: string
  readonly siteUrl?: string | URL
  readonly titleTemplate?: (title: string, applicationName: string) => string
  readonly twitterCreator?: string
}

export type MetadataImage =
  | string
  | URL
  | {
      readonly alt?: string
      readonly height?: number
      readonly url: string | URL
      readonly width?: number
    }

export type CreateMetadataInput = Omit<
  Metadata,
  "applicationName" | "description" | "metadataBase" | "title"
> & {
  readonly description: string
  readonly image?: MetadataImage
  readonly site?: Partial<SeoSiteConfig>
  readonly title: string
}

const defaultSiteConfig: SeoSiteConfig = {
  applicationName: "Harness Template",
  author: {
    name: "Harness Template",
  },
  locale: "en_US",
  publisher: "Harness Template",
  twitterCreator: undefined,
}

export function createMetadata({
  description,
  image,
  site: siteOverrides,
  title,
  ...properties
}: CreateMetadataInput): Metadata {
  const site = {
    ...defaultSiteConfig,
    ...siteOverrides,
  }
  const parsedTitle = formatTitle(title, site)
  const defaultMetadata: Metadata = {
    title: parsedTitle,
    description,
    applicationName: site.applicationName,
    metadataBase:
      site.siteUrl instanceof URL || (typeof site.siteUrl === "string" && site.siteUrl.length > 0)
        ? toUrl(site.siteUrl)
        : undefined,
    authors: site.author ? [site.author] : undefined,
    creator: site.author?.name,
    formatDetection: {
      telephone: false,
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: parsedTitle,
    },
    openGraph: {
      title: parsedTitle,
      description,
      type: "website",
      siteName: site.applicationName,
      locale: site.locale,
    },
    publisher: site.publisher,
    twitter: {
      card: "summary_large_image",
      creator: site.twitterCreator,
    },
  }

  const metadata = merge({}, defaultMetadata, properties)

  if (hasMetadataImage(image)) {
    metadata.openGraph = merge({}, metadata.openGraph, {
      images: [normalizeImage(title, image)],
    })
  }

  return metadata
}

function formatTitle(title: string, site: SeoSiteConfig): string {
  if (site.titleTemplate) {
    return site.titleTemplate(title, site.applicationName)
  }

  return title === site.applicationName ? title : `${title} | ${site.applicationName}`
}

function hasMetadataImage(image: MetadataImage | undefined): image is MetadataImage {
  return image !== undefined && (typeof image !== "string" || image.length > 0)
}

function normalizeImage(title: string, image: MetadataImage) {
  if (typeof image === "string" || image instanceof URL) {
    return {
      url: image,
      width: 1200,
      height: 630,
      alt: title,
    }
  }

  return {
    width: 1200,
    height: 630,
    alt: title,
    ...image,
  }
}

function toUrl(value: string | URL): URL {
  return value instanceof URL ? value : new URL(value)
}
