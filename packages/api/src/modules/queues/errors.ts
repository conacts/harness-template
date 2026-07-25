import { QueueEventInvalidError } from "@repo/queues"
import type { ZodError } from "zod"

export function createQueueEventPayloadInvalidError(error: ZodError): QueueEventInvalidError {
  return new QueueEventInvalidError({
    issues: error.issues.map((issue) => ({
      message: issue.message,
      path: issue.path.map((path) => (typeof path === "symbol" ? path.toString() : path)),
    })),
  })
}
