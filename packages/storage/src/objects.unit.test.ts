import { describe, expect, it } from "vitest"

import {
  createStorageObjectKey,
  normalizeStorageObjectOwner,
  sanitizeStorageFilename,
} from "./objects.js"

describe("storage object helpers", () => {
  it("normalizes organization owners for metadata writes", () => {
    expect(
      normalizeStorageObjectOwner({
        organizationId: "org_1",
        type: "organization",
      })
    ).toEqual({
      organizationId: "org_1",
      ownerId: "org_1",
      ownerType: "organization",
    })
  })

  it("creates deterministic organization storage keys", () => {
    expect(
      createStorageObjectKey({
        id: "obj_1",
        originalFilename: "Policies/Employee Handbook.pdf",
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
        purpose: "document",
      })
    ).toBe("orgs/org_1/documents/obj_1/Employee-Handbook.pdf")
  })

  it("creates scoped system storage keys", () => {
    expect(
      createStorageObjectKey({
        id: "obj_1",
        owner: {
          organizationId: "org_1",
          type: "system",
        },
        purpose: "ai_artifact",
      })
    ).toBe("system/org_1/ai-artifacts/obj_1")
  })

  it("sanitizes filenames into a single safe path segment", () => {
    expect(sanitizeStorageFilename("../Final Report (v2).pdf")).toBe("Final-Report-v2.pdf")
    expect(sanitizeStorageFilename("///")).toBe("object")
  })
})
