import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { OrganizationCreationCard } from "./organization-creation-card"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn<() => void>() }),
}))

describe("organization creation card", () => {
  it("offers signed-in accounts a self-serve organization path", () => {
    const markup = renderToStaticMarkup(<OrganizationCreationCard />)

    expect(markup).toContain("Create your organization")
    expect(markup).toContain("You will become its owner.")
    expect(markup).toContain('name="name"')
    expect(markup).toContain('name="slug"')
    expect(markup).toContain("Create organization")
    expect(markup).not.toContain("Ask an organization owner")
  })
})
