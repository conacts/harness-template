import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { ConnectorsProviderError } from "../../errors.js"
import {
  buildConnectorConnectionRecord,
  buildConnectorExternalResourceRecord,
  buildConnectorSyncCursorRecord,
} from "../../testing/index.js"
import {
  createExportKey,
  createFakeGoogleDriveClient,
  createFakeGoogleDriveCredentialResolver,
  createGoogleDriveProviderDefinition,
  createGoogleDriveTextContent,
  googleDriveDefaultCursorKey,
  googleDriveMimeTypes,
  type GoogleDriveClient,
  type GoogleDriveListFilesInput,
} from "./index.js"

describe("google drive connector provider", () => {
  it("checks health through the resolved credential and fake client", async () => {
    const provider = createGoogleDriveProviderDefinition({
      client: createFakeGoogleDriveClient({
        currentUser: {
          displayName: "Security User",
          emailAddress: "security@example.test",
        },
      }),
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
    })

    const health = await Effect.runPromise(
      provider.checkHealthEffect({
        connection: buildGoogleDriveConnection(),
      })
    )

    expect(health).toEqual({
      healthMessage: "Google Drive account security@example.test is reachable.",
      healthStatus: "healthy",
    })
  })

  it("reports expired or revoked credentials as unhealthy health states", async () => {
    const provider = createGoogleDriveProviderDefinition({
      client: createFakeGoogleDriveClient(),
      credentialResolver: {
        resolveCredentialEffect: () =>
          Effect.fail(
            new ConnectorsProviderError({
              code: "GOOGLE_DRIVE_ACCESS_TOKEN_EXPIRED",
              message: "Google Drive credential access token is expired.",
              operation: "health",
              providerId: "google_drive",
            })
          ),
      },
    })

    const health = await Effect.runPromise(
      provider.checkHealthEffect({
        connection: buildGoogleDriveConnection(),
      })
    )

    expect(health).toEqual({
      healthMessage: "Google Drive credential access token is expired.",
      healthStatus: "unhealthy",
    })
  })

  it("maps Drive file list responses into external resources with cursor state", async () => {
    const listInputs: GoogleDriveListFilesInput[] = []
    const fakeClient = createRecordingGoogleDriveClient(
      createFakeGoogleDriveClient({
        listFiles: [
          {
            files: [
              {
                id: "drive_doc_1",
                mimeType: googleDriveMimeTypes.document,
                modifiedTime: "2026-04-01T12:00:00.000Z",
                name: "Security Policy",
                trashed: false,
                version: "11",
                webViewLink: "https://drive.google.test/doc",
              },
              {
                id: "drive_sheet_1",
                mimeType: googleDriveMimeTypes.sheet,
                modifiedTime: "2026-04-02T12:00:00.000Z",
                name: "Evidence Log",
                trashed: false,
                version: "12",
              },
            ],
            nextPageToken: "page_2",
          },
          {
            files: [
              {
                id: "drive_deleted_1",
                mimeType: "text/plain",
                modifiedTime: "2026-04-03T12:00:00.000Z",
                name: "Old Answer.txt",
                trashed: true,
                version: "13",
              },
            ],
            nextPageToken: null,
          },
        ],
      }),
      listInputs
    )
    const provider = createGoogleDriveProviderDefinition({
      client: fakeClient,
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
      pageSize: 2,
    })

    const result = await Effect.runPromise(
      provider.syncEffect({
        connection: buildGoogleDriveConnection(),
        cursor: null,
        cursorKey: googleDriveDefaultCursorKey,
        mode: "full",
      })
    )

    expect(result.resources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_doc_1",
      "drive_sheet_1",
      "drive_deleted_1",
    ])
    expect(result.resources[0]).toMatchObject({
      displayName: "Security Policy",
      mimeType: googleDriveMimeTypes.document,
      providerModifiedAt: new Date("2026-04-01T12:00:00.000Z"),
      providerVersion: "11",
      status: "active",
    })
    expect(result.resources[0]?.metadata).toMatchObject({
      exportFormat: {
        contentType: "text/plain",
        extension: ".txt",
      },
      googleDriveFileId: "drive_doc_1",
      trashed: false,
    })
    expect(result.resources[2]).toMatchObject({
      providerResourceId: "drive_deleted_1",
      status: "deleted",
    })
    expect(result.cursor).toEqual({
      key: googleDriveDefaultCursorKey,
      value: {
        complete: true,
        nextPageToken: null,
        pageToken: null,
      },
    })
    expect(result.metadata).toMatchObject({
      complete: true,
      pageCount: 2,
      pageSize: 2,
      resourceCount: 3,
    })
    expect(listInputs).toEqual([
      {
        pageSize: 2,
        pageToken: null,
      },
      {
        pageSize: 2,
        pageToken: "page_2",
      },
    ])
  })

  it("uses the cursor next page token for incremental sync", async () => {
    const provider = createGoogleDriveProviderDefinition({
      client: createFakeGoogleDriveClient({
        listFiles: [
          {
            files: [
              {
                id: "drive_text_2",
                mimeType: "text/plain",
                name: "Questionnaire Answers.txt",
                trashed: false,
              },
            ],
            nextPageToken: null,
          },
        ],
      }),
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
    })
    const connection = buildGoogleDriveConnection()

    const result = await Effect.runPromise(
      provider.syncEffect({
        connection,
        cursor: buildConnectorSyncCursorRecord({
          connectionId: connection.id,
          cursorKey: googleDriveDefaultCursorKey,
          cursorValueJson: {
            complete: false,
            nextPageToken: "page_2",
          },
          organizationId: connection.organizationId,
          providerId: "google_drive",
        }),
        cursorKey: googleDriveDefaultCursorKey,
        mode: "incremental",
      })
    )

    expect(result.resources).toHaveLength(1)
    expect(result.cursor?.value).toEqual({
      complete: true,
      nextPageToken: null,
      pageToken: "page_2",
    })
  })

  it("starts full syncs from the first page even when the stored cursor is incomplete", async () => {
    const listInputs: GoogleDriveListFilesInput[] = []
    const fakeClient = createRecordingGoogleDriveClient(
      createFakeGoogleDriveClient({
        listFiles: [
          {
            files: [
              {
                id: "drive_text_1",
                mimeType: "text/plain",
                name: "First Full Sync Page.txt",
                trashed: false,
              },
            ],
            nextPageToken: "page_2",
          },
          {
            files: [
              {
                id: "drive_text_3",
                mimeType: "text/plain",
                name: "Final Full Sync Page.txt",
                trashed: false,
              },
            ],
            nextPageToken: null,
          },
        ],
      }),
      listInputs
    )
    const provider = createGoogleDriveProviderDefinition({
      client: fakeClient,
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
    })
    const connection = buildGoogleDriveConnection()

    const result = await Effect.runPromise(
      provider.syncEffect({
        connection,
        cursor: buildConnectorSyncCursorRecord({
          connectionId: connection.id,
          cursorKey: googleDriveDefaultCursorKey,
          cursorValueJson: {
            complete: false,
            nextPageToken: "page_2",
          },
          organizationId: connection.organizationId,
          providerId: "google_drive",
        }),
        cursorKey: googleDriveDefaultCursorKey,
        mode: "full",
      })
    )

    expect(result.resources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_text_1",
      "drive_text_3",
    ])
    expect(result.cursor?.value).toEqual({
      complete: true,
      nextPageToken: null,
      pageToken: null,
    })
    expect(listInputs).toEqual([
      {
        pageSize: 100,
        pageToken: null,
      },
      {
        pageSize: 100,
        pageToken: "page_2",
      },
    ])
  })

  it("exports Google Docs and Sheets into text-family artifacts", async () => {
    const provider = createGoogleDriveProviderDefinition({
      client: createFakeGoogleDriveClient({
        exportByFileIdAndMimeType: new Map([
          [
            createExportKey("drive_doc_1", "text/plain"),
            createGoogleDriveTextContent("Security policy text", "text/plain"),
          ],
          [
            createExportKey("drive_sheet_1", "text/csv"),
            createGoogleDriveTextContent("control,status\nCC6.1,complete", "text/csv"),
          ],
        ]),
      }),
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
    })
    const connection = buildGoogleDriveConnection()

    const documentArtifact = await Effect.runPromise(
      provider.fetchArtifactEffect({
        connection,
        externalResource: buildGoogleDriveResource({
          displayName: "Security Policy",
          mimeType: googleDriveMimeTypes.document,
          providerResourceId: "drive_doc_1",
          providerVersion: "11",
        }),
        kind: "source",
      })
    )
    const sheetArtifact = await Effect.runPromise(
      provider.fetchArtifactEffect({
        connection,
        externalResource: buildGoogleDriveResource({
          displayName: "Evidence Log",
          mimeType: googleDriveMimeTypes.sheet,
          providerResourceId: "drive_sheet_1",
          providerVersion: "12",
        }),
        kind: "source",
      })
    )

    expect(documentArtifact).toMatchObject({
      contentText: "Security policy text",
      contentType: "text/plain",
      originalFilename: "Security Policy.txt",
      providerVersion: "11",
      status: "available",
    })
    expect(sheetArtifact).toMatchObject({
      contentText: "control,status\nCC6.1,complete",
      contentType: "text/csv",
      originalFilename: "Evidence Log.csv",
      providerVersion: "12",
      status: "available",
    })
  })

  it("downloads text-family files and rejects binary files until OCR exists", async () => {
    const provider = createGoogleDriveProviderDefinition({
      client: createFakeGoogleDriveClient({
        downloadByFileId: new Map([
          [
            "drive_text_1",
            createGoogleDriveTextContent("Plain answers", "text/plain; charset=utf-8"),
          ],
        ]),
      }),
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
    })
    const connection = buildGoogleDriveConnection()

    const artifact = await Effect.runPromise(
      provider.fetchArtifactEffect({
        connection,
        externalResource: buildGoogleDriveResource({
          displayName: "Questionnaire Answers.txt",
          mimeType: "text/plain",
          providerResourceId: "drive_text_1",
        }),
        kind: "source",
      })
    )
    const unsupported = await Effect.runPromise(
      Effect.flip(
        provider.fetchArtifactEffect({
          connection,
          externalResource: buildGoogleDriveResource({
            displayName: "Policy.pdf",
            mimeType: "application/pdf",
            providerResourceId: "drive_pdf_1",
          }),
          kind: "source",
        })
      )
    )

    expect(artifact).toMatchObject({
      contentText: "Plain answers",
      contentType: "text/plain",
      originalFilename: "Questionnaire Answers.txt",
    })
    expect(unsupported).toBeInstanceOf(ConnectorsProviderError)
    expect(unsupported).toMatchObject({
      code: "GOOGLE_DRIVE_UNSUPPORTED_MIME_TYPE",
      operation: "fetch_artifact",
      resourceId: "drive_pdf_1",
    })
  })

  it("rejects fetches for trashed or deleted Drive resources", async () => {
    const provider = createGoogleDriveProviderDefinition({
      client: createFakeGoogleDriveClient(),
      credentialResolver: createFakeGoogleDriveCredentialResolver(),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        provider.fetchArtifactEffect({
          connection: buildGoogleDriveConnection(),
          externalResource: buildGoogleDriveResource({
            displayName: "Old Evidence.txt",
            mimeType: "text/plain",
            providerResourceId: "drive_deleted_1",
            status: "deleted",
          }),
          kind: "source",
        })
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_RESOURCE_DELETED",
      operation: "fetch_artifact",
      resourceId: "drive_deleted_1",
    })
  })
})

function buildGoogleDriveConnection() {
  return buildConnectorConnectionRecord({
    credentialRefId: "account_google_test",
    credentialRefType: "better_auth_account",
    providerId: "google_drive",
    status: "active",
  })
}

function createRecordingGoogleDriveClient(
  client: GoogleDriveClient,
  listInputs: GoogleDriveListFilesInput[]
): GoogleDriveClient {
  return {
    ...client,
    listFilesEffect: (credential, input) => {
      listInputs.push(input)

      return client.listFilesEffect(credential, input)
    },
  }
}

function buildGoogleDriveResource(
  overrides: Partial<ReturnType<typeof buildConnectorExternalResourceRecord>> = {}
) {
  return buildConnectorExternalResourceRecord({
    connectionId: "conn_fixture",
    displayName: "Security Policy",
    mimeType: googleDriveMimeTypes.document,
    providerId: "google_drive",
    providerResourceId: "drive_doc_1",
    providerVersion: "11",
    status: "active",
    ...overrides,
  })
}
