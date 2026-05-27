import { Effect } from "effect"

import type { ConnectorsProviderError } from "../../errors.js"
import type { GoogleDriveCredential, GoogleDriveCredentialResolver } from "./auth.js"
import type {
  GoogleDriveClient,
  GoogleDriveCurrentUser,
  GoogleDriveFileContent,
  GoogleDriveFileList,
} from "./client.js"
import { createGoogleDriveProviderError } from "./errors.js"

export type CreateFakeGoogleDriveClientOptions = {
  readonly currentUser?: GoogleDriveCurrentUser
  readonly downloadByFileId?: ReadonlyMap<string, GoogleDriveFileContent>
  readonly exportByFileIdAndMimeType?: ReadonlyMap<string, GoogleDriveFileContent>
  readonly listFiles?: readonly GoogleDriveFileList[]
}

export function createFakeGoogleDriveClient(
  options: CreateFakeGoogleDriveClientOptions = {}
): GoogleDriveClient {
  const currentUser = options.currentUser ?? {
    displayName: "Drive User",
    emailAddress: "drive@example.test",
  }
  const listFiles = [...(options.listFiles ?? [])]

  return {
    downloadFileEffect: (_credential, input) => {
      const content = options.downloadByFileId?.get(input.fileId)

      if (!content) {
        return Effect.fail(createFakeGoogleDriveMissingFileError(input.fileId, "download"))
      }

      return Effect.succeed(content)
    },
    exportFileEffect: (_credential, input) => {
      const content = options.exportByFileIdAndMimeType?.get(
        createExportKey(input.fileId, input.mimeType)
      )

      if (!content) {
        return Effect.fail(createFakeGoogleDriveMissingFileError(input.fileId, "export"))
      }

      return Effect.succeed(content)
    },
    getCurrentUserEffect: () => Effect.succeed(currentUser),
    listFilesEffect: () =>
      Effect.succeed(
        listFiles.shift() ?? {
          files: [],
          nextPageToken: null,
        }
      ),
  }
}

export function createFakeGoogleDriveCredentialResolver(
  credential: GoogleDriveCredential = {
    accessToken: "google_drive_fake_access_token",
  }
): GoogleDriveCredentialResolver {
  return {
    resolveCredentialEffect: () => Effect.succeed(credential),
  }
}

export function createGoogleDriveTextContent(
  contentText: string,
  contentType: string
): GoogleDriveFileContent {
  return {
    bytes: new TextEncoder().encode(contentText),
    contentType,
  }
}

export function createExportKey(fileId: string, mimeType: string): string {
  return `${fileId}:${mimeType}`
}

function createFakeGoogleDriveMissingFileError(
  fileId: string,
  mode: "download" | "export"
): ConnectorsProviderError {
  return createGoogleDriveProviderError({
    code: "GOOGLE_DRIVE_FAKE_FILE_MISSING",
    message: `Fake Google Drive ${mode} content for ${fileId} was not configured.`,
    operation: "fetch_artifact",
    resourceId: fileId,
  })
}
