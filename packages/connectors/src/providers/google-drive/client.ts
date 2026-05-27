import { Effect } from "effect"

import { ConnectorsProviderError } from "../../errors.js"
import type { GoogleDriveCredential } from "./auth.js"
import { createGoogleDriveProviderError } from "./errors.js"

export type GoogleDriveFile = {
  readonly exportLinks?: Record<string, string> | null
  readonly id?: string | null
  readonly md5Checksum?: string | null
  readonly mimeType?: string | null
  readonly modifiedTime?: string | null
  readonly name?: string | null
  readonly parents?: readonly string[] | null
  readonly size?: string | null
  readonly trashed?: boolean | null
  readonly version?: string | null
  readonly webViewLink?: string | null
}

export type GoogleDriveFileList = {
  readonly files: readonly GoogleDriveFile[]
  readonly nextPageToken: string | null
}

export type GoogleDriveCurrentUser = {
  readonly displayName?: string | null
  readonly emailAddress?: string | null
}

export type GoogleDriveFileContent = {
  readonly bytes: Uint8Array
  readonly contentType: string
}

export type GoogleDriveListFilesInput = {
  readonly pageSize?: number
  readonly pageToken?: string | null
}

export type GoogleDriveExportFileInput = {
  readonly fileId: string
  readonly mimeType: string
}

export type GoogleDriveDownloadFileInput = {
  readonly fileId: string
}

export type GoogleDriveClient = {
  readonly downloadFileEffect: (
    credential: GoogleDriveCredential,
    input: GoogleDriveDownloadFileInput
  ) => Effect.Effect<GoogleDriveFileContent, ConnectorsProviderError>
  readonly exportFileEffect: (
    credential: GoogleDriveCredential,
    input: GoogleDriveExportFileInput
  ) => Effect.Effect<GoogleDriveFileContent, ConnectorsProviderError>
  readonly getCurrentUserEffect: (
    credential: GoogleDriveCredential
  ) => Effect.Effect<GoogleDriveCurrentUser, ConnectorsProviderError>
  readonly listFilesEffect: (
    credential: GoogleDriveCredential,
    input: GoogleDriveListFilesInput
  ) => Effect.Effect<GoogleDriveFileList, ConnectorsProviderError>
}

export type CreateGoogleDriveClientOptions = {
  readonly baseUrl?: string
  readonly fetch?: typeof fetch
  readonly pageSize?: number
}

const defaultGoogleDriveApiBaseUrl = "https://www.googleapis.com"
const defaultGoogleDrivePageSize = 100
const googleDriveFileFields = [
  "id",
  "name",
  "mimeType",
  "modifiedTime",
  "trashed",
  "version",
  "md5Checksum",
  "size",
  "webViewLink",
  "parents",
  "exportLinks",
].join(",")

export function createGoogleDriveClient(
  options: CreateGoogleDriveClientOptions = {}
): GoogleDriveClient {
  const fetchImpl = options.fetch ?? fetch
  const baseUrl = options.baseUrl ?? defaultGoogleDriveApiBaseUrl
  const pageSize = options.pageSize ?? defaultGoogleDrivePageSize

  return {
    downloadFileEffect: (credential, input) =>
      requestGoogleDriveBytesEffect(fetchImpl, {
        credential,
        fallbackContentType: "application/octet-stream",
        operation: "fetch_artifact",
        path: `/drive/v3/files/${encodeURIComponent(input.fileId)}`,
        query: {
          alt: "media",
          supportsAllDrives: "true",
        },
        resourceId: input.fileId,
        urlBase: baseUrl,
      }),
    exportFileEffect: (credential, input) =>
      requestGoogleDriveBytesEffect(fetchImpl, {
        credential,
        fallbackContentType: input.mimeType,
        operation: "fetch_artifact",
        path: `/drive/v3/files/${encodeURIComponent(input.fileId)}/export`,
        query: {
          mimeType: input.mimeType,
        },
        resourceId: input.fileId,
        urlBase: baseUrl,
      }),
    getCurrentUserEffect: (credential) =>
      requestGoogleDriveJsonEffect<{
        readonly user?: GoogleDriveCurrentUser | null
      }>(fetchImpl, {
        credential,
        operation: "health",
        path: "/drive/v3/about",
        query: {
          fields: "user(displayName,emailAddress)",
        },
        urlBase: baseUrl,
      }).pipe(Effect.map((response) => response.user ?? {})),
    listFilesEffect: (credential, input) =>
      requestGoogleDriveJsonEffect<{
        readonly files?: readonly GoogleDriveFile[]
        readonly nextPageToken?: string | null
      }>(fetchImpl, {
        credential,
        operation: "sync",
        path: "/drive/v3/files",
        query: {
          corpora: "user",
          fields: `nextPageToken,files(${googleDriveFileFields})`,
          includeItemsFromAllDrives: "true",
          orderBy: "modifiedTime desc",
          pageSize: String(input.pageSize ?? pageSize),
          q: "mimeType != 'application/vnd.google-apps.folder'",
          spaces: "drive",
          supportsAllDrives: "true",
          ...(input.pageToken ? { pageToken: input.pageToken } : {}),
        },
        urlBase: baseUrl,
      }).pipe(
        Effect.map((response) => ({
          files: response.files ?? [],
          nextPageToken: response.nextPageToken ?? null,
        }))
      ),
  }
}

function requestGoogleDriveJsonEffect<T>(
  fetchImpl: typeof fetch,
  input: GoogleDriveRequestInput
): Effect.Effect<T, ConnectorsProviderError> {
  return Effect.tryPromise({
    try: async () => {
      const response = await fetchImpl(createGoogleDriveUrl(input), {
        headers: createGoogleDriveHeaders(input.credential),
        method: "GET",
      })

      if (!response.ok) {
        throw await createGoogleDriveHttpError(response, input)
      }

      return (await response.json()) as T
    },
    catch: (cause) => mapGoogleDriveClientError(cause, input),
  })
}

function requestGoogleDriveBytesEffect(
  fetchImpl: typeof fetch,
  input: GoogleDriveRequestInput & {
    readonly fallbackContentType: string
  }
): Effect.Effect<GoogleDriveFileContent, ConnectorsProviderError> {
  return Effect.tryPromise({
    try: async () => {
      const response = await fetchImpl(createGoogleDriveUrl(input), {
        headers: createGoogleDriveHeaders(input.credential),
        method: "GET",
      })

      if (!response.ok) {
        throw await createGoogleDriveHttpError(response, input)
      }

      const bytes = new Uint8Array(await response.arrayBuffer())

      return {
        bytes,
        contentType: response.headers.get("content-type") ?? input.fallbackContentType,
      }
    },
    catch: (cause) => mapGoogleDriveClientError(cause, input),
  })
}

type GoogleDriveRequestInput = {
  readonly credential: GoogleDriveCredential
  readonly operation: "fetch_artifact" | "health" | "sync"
  readonly path: string
  readonly query?: Readonly<Record<string, string>>
  readonly resourceId?: string | null
  readonly urlBase: string
}

function createGoogleDriveUrl(input: GoogleDriveRequestInput): string {
  const url = new URL(input.path, input.urlBase)

  for (const [key, value] of Object.entries(input.query ?? {})) {
    url.searchParams.set(key, value)
  }

  return url.toString()
}

function createGoogleDriveHeaders(credential: GoogleDriveCredential): HeadersInit {
  return {
    Authorization: `Bearer ${credential.accessToken}`,
  }
}

async function createGoogleDriveHttpError(
  response: Response,
  input: GoogleDriveRequestInput
): Promise<ConnectorsProviderError> {
  const errorBody = await readGoogleDriveErrorBody(response)
  const message = errorBody.message ?? `Google Drive request failed with HTTP ${response.status}.`
  const failure = classifyGoogleDriveHttpFailure(response.status, errorBody)

  return createGoogleDriveProviderError({
    code: failure.code,
    message,
    operation: input.operation,
    resourceId: input.resourceId,
    retryable: failure.retryable,
  })
}

async function readGoogleDriveErrorBody(response: Response): Promise<{
  readonly message?: string
  readonly reasons: readonly string[]
}> {
  try {
    const body = (await response.json()) as {
      readonly error?: {
        readonly errors?: readonly {
          readonly reason?: string | null
        }[]
        readonly message?: string
      }
    }

    return {
      message: body.error?.message,
      reasons:
        body.error?.errors
          ?.map((error) => error.reason)
          .filter((reason): reason is string => typeof reason === "string" && reason.length > 0) ??
        [],
    }
  } catch {
    return {
      reasons: [],
    }
  }
}

function classifyGoogleDriveHttpFailure(
  status: number,
  errorBody: {
    readonly message?: string
    readonly reasons: readonly string[]
  }
): {
  readonly code: string
  readonly retryable: boolean
} {
  if (status === 401) {
    return {
      code: "GOOGLE_DRIVE_CREDENTIAL_REVOKED",
      retryable: false,
    }
  }

  if (isGoogleDriveCursorInvalidError(status, errorBody)) {
    return {
      code: "GOOGLE_DRIVE_CURSOR_INVALID",
      retryable: false,
    }
  }

  if (isGoogleDriveRateLimitError(status, errorBody)) {
    return {
      code: "GOOGLE_DRIVE_RATE_LIMITED",
      retryable: true,
    }
  }

  return {
    code: `GOOGLE_DRIVE_HTTP_${status}`,
    retryable: status >= 500,
  }
}

function isGoogleDriveCursorInvalidError(
  status: number,
  errorBody: {
    readonly message?: string
    readonly reasons: readonly string[]
  }
): boolean {
  if (status !== 400) {
    return false
  }

  const message = errorBody.message?.toLowerCase() ?? ""
  const reasons = errorBody.reasons.map((reason) => reason.toLowerCase())

  return (
    reasons.some((reason) => reason.includes("invalidpagetoken")) ||
    message.includes("invalid page token") ||
    message.includes("pagetoken")
  )
}

function isGoogleDriveRateLimitError(
  status: number,
  errorBody: {
    readonly message?: string
    readonly reasons: readonly string[]
  }
): boolean {
  if (status === 429) {
    return true
  }

  if (status !== 403) {
    return false
  }

  const message = errorBody.message?.toLowerCase() ?? ""
  const reasons = errorBody.reasons.map((reason) => reason.toLowerCase())

  return (
    reasons.some(
      (reason) =>
        reason.includes("ratelimit") ||
        reason.includes("limitexceeded") ||
        reason.includes("quota") ||
        reason === "userratelimitexceeded"
    ) ||
    message.includes("rate limit") ||
    message.includes("quota")
  )
}

function mapGoogleDriveClientError(
  cause: unknown,
  input: GoogleDriveRequestInput
): ConnectorsProviderError {
  if (cause instanceof ConnectorsProviderError) {
    return cause
  }

  return createGoogleDriveProviderError({
    code: "GOOGLE_DRIVE_CLIENT_ERROR",
    message: cause instanceof Error ? cause.message : "Google Drive client request failed.",
    operation: input.operation,
    resourceId: input.resourceId,
    retryable: true,
  })
}
