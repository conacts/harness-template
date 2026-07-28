import { describe, expect, it } from "vitest"

import { buildStorageObjectRecord, storageObjectRecordInputBuilder } from "./index.js"

describe("storage testing helpers", () => {
  it("builds deterministic storage record inputs", () => {
    const input = storageObjectRecordInputBuilder()
      .forOrganization("org_demo")
      .file({
        byteSize: 12,
        contentType: "text/markdown",
        originalFilename: "security policy.md",
      })
      .purpose("document")
      .build()

    expect(input).toMatchObject({
      byteSize: 12,
      contentType: "text/markdown",
      organizationId: "org_demo",
      ownerId: "org_demo",
      ownerType: "organization",
      purpose: "document",
    })
    expect(input.objectKey).toContain("orgs/org_demo/documents/")
  })

  it("builds full storage records for memory scenarios", () => {
    const record = buildStorageObjectRecord({
      id: "obj_demo",
      organizationId: "org_demo",
      ownerId: "org_demo",
    })

    expect(record).toMatchObject({
      id: "obj_demo",
      organizationId: "org_demo",
      provider: "local_fake",
      status: "pending",
    })
    expect(record.objectKey).toContain("orgs/org_demo/documents/obj_demo/")
    expect(record.objectKey).not.toContain("org_storage_test")
    expect(record.objectKey).not.toContain("obj_storage_test")
  })
})
