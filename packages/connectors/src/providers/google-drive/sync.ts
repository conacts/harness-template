import { Effect } from "effect"

import type { ConnectorJsonObject } from "../../connectors.js"
import type { ConnectorsProviderError } from "../../errors.js"
import type { ConnectorProviderSyncInput, ConnectorProviderSyncResult } from "../types.js"
import type { GoogleDriveCredentialResolver } from "./auth.js"
import type { GoogleDriveClient } from "./client.js"
import { mapGoogleDriveFileToExternalResourceEffect } from "./mapper.js"

export const googleDriveDefaultCursorKey = "google_drive_files"
export const googleDriveDefaultPageSize = 100

export function syncGoogleDriveConnectorEffect(
  dependencies: {
    readonly client: GoogleDriveClient
    readonly credentialResolver: GoogleDriveCredentialResolver
    readonly pageSize?: number
  },
  input: ConnectorProviderSyncInput
): Effect.Effect<ConnectorProviderSyncResult, ConnectorsProviderError> {
  return Effect.gen(function* () {
    const credential = yield* dependencies.credentialResolver.resolveCredentialEffect(
      input.connection,
      "sync"
    )
    const pageToken = readCursorPageToken(input.cursor?.cursorValueJson)
    const fileList = yield* dependencies.client.listFilesEffect(credential, {
      pageSize: dependencies.pageSize ?? googleDriveDefaultPageSize,
      pageToken,
    })
    const resources = yield* Effect.all(
      fileList.files.map((file) => mapGoogleDriveFileToExternalResourceEffect(file))
    )
    const complete = !fileList.nextPageToken

    return {
      artifactCount: 0,
      cursor: {
        key: input.cursorKey ?? googleDriveDefaultCursorKey,
        value: {
          complete,
          nextPageToken: fileList.nextPageToken,
          pageToken,
        },
      },
      metadata: {
        complete,
        pageSize: dependencies.pageSize ?? googleDriveDefaultPageSize,
        provider: "google_drive",
        resourceCount: resources.length,
      },
      resources,
    }
  })
}

function readCursorPageToken(value: ConnectorJsonObject | null | undefined): string | null {
  if (!value) {
    return null
  }

  const complete = value.complete

  if (complete === true) {
    return null
  }

  const nextPageToken = value.nextPageToken

  return typeof nextPageToken === "string" && nextPageToken.trim() ? nextPageToken.trim() : null
}
