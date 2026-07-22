import {
  createExportsService,
  createMarkdownExportToolDefinition,
  type CreateMarkdownExportToolInput,
  type CreateMarkdownExportToolOutput,
} from "@repo/exports"
import { createApiExportSourceResourceValidator } from "@repo/api"
import { createStorageService, type StorageBlobService } from "@repo/storage"
import { executeToolEffect, type ToolExecutionContext } from "@repo/tools"
import { Effect } from "effect"

export type ExecuteMarkdownExportToolStepInput = {
  readonly context: ToolExecutionContext
  readonly input: CreateMarkdownExportToolInput
}

export async function executeMarkdownExportToolStep(
  input: ExecuteMarkdownExportToolStepInput
): Promise<CreateMarkdownExportToolOutput> {
  const storage = createStorageService({
    getBlobService: () => createJourneyStorageBlobService(),
  })
  const tool = createMarkdownExportToolDefinition(
    createExportsService({
      sourceResources: createApiExportSourceResourceValidator(),
      storage,
    })
  )

  return Effect.runPromise(
    executeToolEffect(tool, {
      context: input.context,
      input: input.input,
    })
  )
}

function createJourneyStorageBlobService(): StorageBlobService {
  const uploadStorageObjectBlobEffect: StorageBlobService["uploadStorageObjectBlobEffect"] = (
    input
  ) =>
    Effect.succeed({
      contentDisposition: `attachment; filename="${input.objectKey.split("/").at(-1) ?? "export.md"}"`,
      contentType: input.contentType ?? "application/octet-stream",
      downloadUrl: `https://example.invalid/${input.objectKey}`,
      etag: `journey-${input.objectKey}`,
      pathname: input.objectKey,
      url: `https://example.invalid/${input.objectKey}`,
    })
  const deleteStorageObjectBlobEffect: StorageBlobService["deleteStorageObjectBlobEffect"] = () =>
    Effect.void
  const readStorageObjectBlobTextEffect: StorageBlobService["readStorageObjectBlobTextEffect"] = (
    input
  ) =>
    Effect.succeed({
      byteSize: 0,
      contentText: "",
      contentType: "text/plain",
      etag: `journey-${input.objectKey}`,
    })

  return {
    deleteStorageObjectBlobEffect,
    deleteStorageObjectEffect: deleteStorageObjectBlobEffect,
    readStorageObjectBlobTextEffect,
    readStorageObjectTextEffect: readStorageObjectBlobTextEffect,
    uploadStorageObjectBlobEffect,
    uploadStorageObjectEffect: uploadStorageObjectBlobEffect,
  }
}
