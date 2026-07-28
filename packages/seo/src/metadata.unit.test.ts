import { describe, expect, it } from "vitest"

import { createMetadata } from "./metadata.js"

describe("createMetadata", () => {
  it("creates default app metadata", () => {
    expect(
      createMetadata({
        title: "Home",
        description: "A TypeScript starter repository for agent-built applications.",
      })
    ).toMatchObject({
      title: "Home | Harness Template",
      description: "A TypeScript starter repository for agent-built applications.",
      applicationName: "Harness Template",
      openGraph: {
        title: "Home | Harness Template",
        description: "A TypeScript starter repository for agent-built applications.",
        siteName: "Harness Template",
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
      },
    })
  })

  it("keeps app-owned site overrides explicit", () => {
    const metadata = createMetadata({
      title: "Docs",
      description: "Project documentation.",
      image: "/og.png",
      site: {
        applicationName: "Custom App",
        siteUrl: "https://example.com",
      },
    })

    expect(metadata.title).toBe("Docs | Custom App")
    expect(metadata.metadataBase?.toString()).toBe("https://example.com/")
    expect(metadata.openGraph).toMatchObject({
      siteName: "Custom App",
      images: [
        {
          url: "/og.png",
          width: 1200,
          height: 630,
          alt: "Docs",
        },
      ],
    })
  })

  it("preserves URL object site origins", () => {
    const siteUrl = new URL("https://example.com/docs")
    const metadata = createMetadata({
      title: "Docs",
      description: "Project documentation.",
      site: {
        siteUrl,
      },
    })

    expect(metadata.metadataBase).toBe(siteUrl)
  })

  it("omits an empty image string", () => {
    const metadata = createMetadata({
      title: "Docs",
      description: "Project documentation.",
      image: "",
    })

    expect(metadata.openGraph).not.toHaveProperty("images")
  })
})
