import { describe, expect, it } from "vitest"

describe("@repo/analytics/server", () => {
  it("can be imported in a plain Node test runtime", async () => {
    await expect(import("./server.js")).resolves.toHaveProperty("analytics")
  })
})
