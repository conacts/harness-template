import { describe, expect, it } from "vitest"

import { exportArtifactFormatValues, exportArtifactStatusValues } from "@repo/db/schema"

import { exportArtifactFormats, exportArtifactStatuses } from "./exports.js"

describe("exports vocabulary drift", () => {
  it("keeps package export formats aligned with database checks", () => {
    expect([...exportArtifactFormats]).toEqual([...exportArtifactFormatValues])
  })

  it("keeps package export statuses aligned with database checks", () => {
    expect([...exportArtifactStatuses]).toEqual([...exportArtifactStatusValues])
  })
})
