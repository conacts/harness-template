import { createAuditService } from "@repo/audit"
import { createDocumentsService, type DocumentsService } from "@repo/documents"
import { createStorageService } from "@repo/storage"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { createConnectorsServiceDependencies } from "./dependencies.js"

vi.mock("@repo/documents", () => ({
  createDocumentsService: vi.fn<typeof createDocumentsService>(),
}))

describe("connectors service dependencies", () => {
  it("constructs lazy Documents with database persistence and selected storage only", async () => {
    const documents = {} as DocumentsService
    const storage = createStorageService()

    vi.mocked(createDocumentsService).mockReturnValue(documents)

    const dependencies = createConnectorsServiceDependencies({
      audit: createAuditService(),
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
