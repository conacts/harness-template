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
const googleDriveInvalidResponseCode = "GOOGLE_DRIVE_INVALID_RESPONSE"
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
      requestGoogleDriveJsonEffect(
        fetchImpl,
        {
          credential,
          operation: "health",
          path: "/drive/v3/about",
          query: {
            fields: "user(displayName,emailAddress)",
          },
          urlBase: baseUrl,
        },
        decodeGoogleDriveAboutResponse
      ).pipe(Effect.map((response) => response.user ?? {})),
    listFilesEffect: (credential, input) =>
      requestGoogleDriveJsonEffect(
        fetchImpl,
        {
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
            ...(input.pageToken !== null &&
            input.pageToken !== undefined &&
            input.pageToken.length > 0
              ? { pageToken: input.pageToken }
              : {}),
          },
          urlBase: baseUrl,
        },
        decodeGoogleDriveFileListResponse
      ).pipe(
        Effect.map((response) => ({
          files: response.files ?? [],
          nextPageToken: response.nextPageToken ?? null,
        }))
      ),
  }
}

function requestGoogleDriveJsonEffect<T>(
  fetchImpl: typeof fetch,
  input: GoogleDriveRequestInput,
  decode: (value: unknown) => T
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

      const body: unknown = await response.json()
      return decode(body)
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
    const body: unknown = await response.json()
    if (!isUnknownRecord(body) || !isUnknownRecord(body.error)) {
      return { reasons: [] }
    }
    const errors: unknown[] = Array.isArray(body.error.errors) ? body.error.errors : []

    return {
      message: typeof body.error.message === "string" ? body.error.message : undefined,
      reasons: errors.flatMap((error) =>
        isUnknownRecord(error) && typeof error.reason === "string" && error.reason.length > 0
          ? [error.reason]
          : []
      ),
    }
  } catch {
    return {
      reasons: [],
    }
  }
}

function decodeGoogleDriveAboutResponse(value: unknown): {
  readonly user?: GoogleDriveCurrentUser | null
} {
  if (!isUnknownRecord(value)) {
    throw new GoogleDriveResponseValidationError("Google Drive about response must be an object.")
  }
  if (value.user === undefined || value.user === null) {
    return { user: value.user }
  }
  if (!isUnknownRecord(value.user)) {
    throw new GoogleDriveResponseValidationError(
      "Google Drive about response user must be an object."
    )
  }
  return {
    user: {
      displayName: readOptionalNullableString(value.user, "displayName"),
      emailAddress: readOptionalNullableString(value.user, "emailAddress"),
    },
  }
}

function decodeGoogleDriveFileListResponse(value: unknown): {
  readonly files?: readonly GoogleDriveFile[]
  readonly nextPageToken?: string | null
} {
  if (!isUnknownRecord(value)) {
    throw new GoogleDriveResponseValidationError(
      "Google Drive file list response must be an object."
    )
  }
  const files = value.files
  if (files !== undefined && !Array.isArray(files)) {
    throw new GoogleDriveResponseValidationError(
      "Google Drive file list response field files must be an array when present."
    )
  }

  const fileValues: unknown[] = files ?? []
  return {
    files: fileValues.map(decodeGoogleDriveFile),
    nextPageToken: readOptionalNullableString(value, "nextPageToken"),
  }
}

function decodeGoogleDriveFile(value: unknown): GoogleDriveFile {
  if (!isUnknownRecord(value)) {
    throw new GoogleDriveResponseValidationError("Google Drive file entries must be objects.")
  }
  return {
    exportLinks: readOptionalNullableStringRecord(value, "exportLinks"),
    id: readOptionalNullableString(value, "id"),
    md5Checksum: readOptionalNullableString(value, "md5Checksum"),
    mimeType: readOptionalNullableString(value, "mimeType"),
    modifiedTime: readOptionalNullableString(value, "modifiedTime"),
    name: readOptionalNullableString(value, "name"),
    parents: readOptionalNullableStringArray(value, "parents"),
    size: readOptionalNullableString(value, "size"),
    trashed: readOptionalNullableBoolean(value, "trashed"),
    version: readOptionalNullableString(value, "version"),
    webViewLink: readOptionalNullableString(value, "webViewLink"),
  }
}

function readOptionalNullableString(
  record: Readonly<Record<string, unknown>>,
  key: string
): string | null | undefined {
  const value = record[key]
  if (value === undefined || value === null || typeof value === "string") {
    return value
  }
  throw new GoogleDriveResponseValidationError(
    `Google Drive response field ${key} must be a string or null.`
  )
}

function readOptionalNullableBoolean(
  record: Readonly<Record<string, unknown>>,
  key: string
): boolean | null | undefined {
  const value = record[key]
  if (value === undefined || value === null || typeof value === "boolean") {
    return value
  }
  throw new GoogleDriveResponseValidationError(
    `Google Drive response field ${key} must be a boolean or null.`
  )
}

function readOptionalNullableStringArray(
  record: Readonly<Record<string, unknown>>,
  key: string
): readonly string[] | null | undefined {
  const value = record[key]
  if (value === undefined || value === null) {
    return value
  }
  if (!Array.isArray(value)) {
    throw new GoogleDriveResponseValidationError(
      `Google Drive response field ${key} must be an array or null.`
    )
  }
  const entries: unknown[] = value
  if (!entries.every((entry) => typeof entry === "string")) {
    throw new GoogleDriveResponseValidationError(
      `Google Drive response field ${key} must contain only strings.`
    )
  }
  return entries.flatMap((entry) => (typeof entry === "string" ? [entry] : []))
}

function readOptionalNullableStringRecord(
  record: Readonly<Record<string, unknown>>,
  key: string
): Record<string, string> | null | undefined {
  const value = record[key]
  if (value === undefined || value === null) {
    return value
  }
  if (!isUnknownRecord(value)) {
    throw new GoogleDriveResponseValidationError(
      `Google Drive response field ${key} must be an object or null.`
    )
  }
  const result: Record<string, string> = {}
  for (const [entryKey, entryValue] of Object.entries(value)) {
    if (typeof entryValue !== "string") {
      throw new GoogleDriveResponseValidationError(
        `Google Drive response field ${key} must contain only strings.`
      )
    }
    result[entryKey] = entryValue
  }
  return result
}

class GoogleDriveResponseValidationError extends Error {
  readonly name = "GoogleDriveResponseValidationError"
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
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

  if (cause instanceof GoogleDriveResponseValidationError) {
    return createGoogleDriveProviderError({
      code: googleDriveInvalidResponseCode,
      message: cause.message,
      operation: input.operation,
      resourceId: input.resourceId,
      retryable: false,
    })
  }

  return createGoogleDriveProviderError({
    code: "GOOGLE_DRIVE_CLIENT_ERROR",
    message: cause instanceof Error ? cause.message : "Google Drive client request failed.",
    operation: input.operation,
    resourceId: input.resourceId,
    retryable: true,
  })
}
