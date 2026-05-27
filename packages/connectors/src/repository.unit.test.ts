import { describe, it } from "vitest"

import {
  createMemoryConnectorsRepository,
  runConnectorsRepositoryContract,
} from "./testing/index.js"

describe("connectors memory repository", () => {
  it("satisfies the shared repository contract", async () => {
    await runConnectorsRepositoryContract({
      idPrefix: "memory_contract",
      organizationId: "org_memory_contract",
      repository: createMemoryConnectorsRepository(),
    })
  })
})
