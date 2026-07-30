import { createDocumentsService } from "@repo/documents"
import { createStorageService } from "@repo/storage/core"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { createConnectorsServiceDependencies } from "./dependencies.js"

vi.mock("@repo/documents", () => ({
  createDocumentsService: vi.fn<typeof createDocumentsService>(),
}))

describe("connectors service dependencies", () => {
  it("constructs lazy Documents with database persistence and selected storage only", async () => {
    const storage = createStorageService()
    const documentsModule =
      await vi.importActual<typeof import("@repo/documents")>("@repo/documents")
    const documents = documentsModule.createDocumentsService({
      persistenceMode: "database",
      storage,
    })

    vi.mocked(createDocumentsService).mockReturnValue(documents)

    const dependencies = createConnectorsServiceDependencies({
      storage,
    })
    const resolvedDocuments = await Effect.runPromise(dependencies.resolveDocumentsServiceEffect())

    expect(resolvedDocuments).toBe(documents)
    expect(vi.mocked(createDocumentsService).mock.calls).toEqual([
      [
        {
          persistenceMode: "database",
          storage,
        },
      ],
    ])
  })
})
