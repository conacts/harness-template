import {
  createExportsService,
  createMarkdownExportToolDefinition,
  type CreateMarkdownExportToolInput,
  type CreateMarkdownExportToolOutput,
} from "@repo/exports"
import { createApiExportSourceResourceValidator } from "@repo/api"
import { createStorageService, type StorageLifecycleProviderService } from "@repo/storage"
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

function createJourneyStorageBlobService(): StorageLifecycleProviderService {
  const uploadStorageObjectEffect: StorageLifecycleProviderService["uploadStorageObjectEffect"] = (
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
  const deleteStorageObjectEffect: StorageLifecycleProviderService["deleteStorageObjectEffect"] =
    () => Effect.void
  const readStorageObjectTextEffect: StorageLifecycleProviderService["readStorageObjectTextEffect"] =
    (input) =>
      Effect.succeed({
        byteSize: 0,
        contentText: "",
        contentType: "text/plain",
        etag: `journey-${input.objectKey}`,
      })

  return {
    deleteStorageObjectEffect,
    readStorageObjectTextEffect,
    uploadStorageObjectEffect,
  }
}
