import { describe, expect, it } from "vitest"

import { documentServiceAccessClassifications } from "./access-classification.js"
import { createDocumentsService } from "./factory.js"

describe("document service access classifications", () => {
  it("classifies every exported service method", () => {
    const service = createDocumentsService()

    expect(Object.keys(documentServiceAccessClassifications).sort()).toEqual(
      Object.keys(service).sort()
    )
  })

  it("requires resource-reader callers to authorize the enclosing product action", () => {
    expect(documentServiceAccessClassifications.validateDocumentCitationSourceEffect).toEqual({
      allowedCallers: ["resource-link validators"],
      constraint:
        "The caller must authorize the citation or attachment action before validating source ownership.",
      kind: "resource-reader",
    })
  })
})
