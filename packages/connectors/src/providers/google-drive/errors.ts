import { ConnectorsProviderError } from "../../errors.js"
import type { ConnectorProviderOperation } from "../types.js"

export const googleDriveProviderId = "google_drive"

export function createGoogleDriveProviderError(args: {
  readonly code: string
  readonly message: string
  readonly operation: ConnectorProviderOperation
  readonly resourceId?: string | null
  readonly retryable?: boolean
}): ConnectorsProviderError {
  return new ConnectorsProviderError({
    ...args,
    providerId: googleDriveProviderId,
  })
}

export function createGoogleDriveUnsupportedMimeTypeError(input: {
  readonly mimeType: string | null
  readonly operation: ConnectorProviderOperation
  readonly resourceId: string
}): ConnectorsProviderError {
  return createGoogleDriveProviderError({
    code: "GOOGLE_DRIVE_UNSUPPORTED_MIME_TYPE",
    message: `Google Drive file ${input.resourceId} has unsupported MIME type ${input.mimeType ?? "<missing>"}.`,
    operation: input.operation,
    resourceId: input.resourceId,
  })
}

export function mapGoogleDriveUnknownError(
  cause: unknown,
  input: {
    readonly operation: ConnectorProviderOperation
    readonly resourceId?: string | null
  }
): ConnectorsProviderError {
  if (cause instanceof ConnectorsProviderError) {
    return cause
  }

  return createGoogleDriveProviderError({
    code: "GOOGLE_DRIVE_OPERATION_FAILED",
    message:
      cause instanceof Error ? cause.message : `Google Drive ${input.operation} operation failed.`,
    operation: input.operation,
    resourceId: input.resourceId,
    retryable: false,
  })
}
