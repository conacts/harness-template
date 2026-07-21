import { describe, expect, it } from "vitest"

import { connectorServiceAccessClassifications } from "./access-classification.js"
import { createConnectorsService } from "./factory.js"

describe("connector service access classifications", () => {
  it("classifies every exported service method", () => {
    const service = createConnectorsService()

    expect(Object.keys(connectorServiceAccessClassifications).sort()).toEqual(
      Object.keys(service).sort()
    )
  })

  it("keeps terminal sync writes inside the authorized provider workflow", () => {
    expect(connectorServiceAccessClassifications.completeSyncJobEffect).toEqual({
      allowedCallers: ["connector provider workflow"],
      boundary: "workflow",
      constraint:
        "Only the provider workflow that authorized and started the sync may record its terminal state.",
      kind: "internal-port",
    })
    expect(connectorServiceAccessClassifications.failSyncJobEffect).toEqual(
      connectorServiceAccessClassifications.completeSyncJobEffect
    )
  })
})
