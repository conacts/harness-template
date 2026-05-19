import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"

export const apiErrorCodes = [
  "API_KEY_FORBIDDEN",
  "API_KEY_INVALID",
  "API_KEY_MISSING",
  "HTTP_ERROR",
  "INTERNAL_SERVER_ERROR",
  "NOT_FOUND",
  "PROJECT_NOT_FOUND",
  "PROJECT_ORGANIZATION_FORBIDDEN",
  "PROJECT_ORGANIZATION_REQUIRED",
  "PROJECT_UPDATE_EMPTY",
  "VALIDATION_FAILED",
] as const

export type ApiErrorCode = (typeof apiErrorCodes)[number]

export type ApiErrorOptions = {
  details?: unknown
}

export class ApiError extends HTTPException {
  readonly code: ApiErrorCode
  readonly details?: unknown

  constructor(
    status: ContentfulStatusCode,
    code: ApiErrorCode,
    message: string,
    options: ApiErrorOptions = {}
  ) {
    super(status, { message })
    this.code = code
    this.details = options.details
  }
}
