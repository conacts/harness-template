import { Effect } from "effect"

import type { ConnectorJsonObject } from "../../connectors.js"
import type { ConnectorsProviderError } from "../../errors.js"
import type { ConnectorProviderSyncInput, ConnectorProviderSyncResult } from "../types.js"
import type { GoogleDriveCredential, GoogleDriveCredentialResolver } from "./auth.js"
import type { GoogleDriveClient, GoogleDriveFile } from "./client.js"
import { mapGoogleDriveFileToExternalResourceEffect } from "./mapper.js"

export const googleDriveDefaultCursorKey = "google_drive_files"
export const googleDriveDefaultPageSize = 100

type GoogleDriveSyncPage = {
  readonly files: readonly GoogleDriveFile[]
  readonly nextPageToken: string | null
  readonly pageCount: number
}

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
    const pageSize = dependencies.pageSize ?? googleDriveDefaultPageSize
    const pageToken =
      input.mode === "full" ? null : readCursorPageToken(input.cursor?.cursorValueJson)
    const fileList =
      input.mode === "full"
        ? yield* listAllGoogleDriveFilesEffect(dependencies.client, credential, pageSize)
        : yield* listGoogleDriveFilesPageEffect(dependencies.client, credential, {
            pageSize,
            pageToken,
          })
    const resources = yield* Effect.all(
      fileList.files.map((file) => mapGoogleDriveFileToExternalResourceEffect(file))
    )
    const complete =
      input.mode === "full" ||
      fileList.nextPageToken === null ||
      fileList.nextPageToken.length === 0

    return {
      artifactCount: 0,
      cursor: {
        key: input.cursorKey ?? googleDriveDefaultCursorKey,
        value: {
          complete,
          nextPageToken: input.mode === "full" ? null : fileList.nextPageToken,
          pageToken,
        },
      },
      metadata: {
        complete,
        pageCount: fileList.pageCount,
        pageSize,
        provider: "google_drive",
        resourceCount: resources.length,
      },
      resources,
    }
  })
}

function listAllGoogleDriveFilesEffect(
  client: GoogleDriveClient,
  credential: GoogleDriveCredential,
  pageSize: number
): Effect.Effect<GoogleDriveSyncPage, ConnectorsProviderError> {
  return Effect.gen(function* () {
    const files: GoogleDriveFile[] = []
    let pageCount = 0
    let pageToken: string | null = null

    do {
      const page: GoogleDriveSyncPage = yield* listGoogleDriveFilesPageEffect(client, credential, {
        pageSize,
        pageToken,
      })

      files.push(...page.files)
      pageCount += 1
      pageToken = page.nextPageToken
    } while (pageToken !== null && pageToken.length > 0)

    return {
      files,
      nextPageToken: null,
      pageCount,
    }
  })
}

function listGoogleDriveFilesPageEffect(
  client: GoogleDriveClient,
  credential: GoogleDriveCredential,
  input: {
    readonly pageSize: number
    readonly pageToken: string | null
  }
): Effect.Effect<GoogleDriveSyncPage, ConnectorsProviderError> {
  return client
    .listFilesEffect(credential, {
      pageSize: input.pageSize,
      pageToken: input.pageToken,
    })
    .pipe(Effect.map((page) => ({ ...page, pageCount: 1 })))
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
