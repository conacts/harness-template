import { createRequestId, isRequestId } from "@repo/next-config"

/** Returns a bounded ID suitable for browser-to-API request correlation. */
export function getRequestCorrelationId(headers: Headers): string {
  const requestId = headers.get("x-request-id")

  return isRequestId(requestId) ? requestId : createRequestId()
}
