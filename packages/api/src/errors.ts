import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"

export type ApiErrorOptions = {
  details?: unknown
}

export class ApiError extends HTTPException {
  readonly details?: unknown

  constructor(
    status: ContentfulStatusCode,
    message: string,
    options: ApiErrorOptions = {}
  ) {
    super(status, { message })
    this.details = options.details
  }
}
