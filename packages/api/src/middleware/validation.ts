import type { Context } from "hono"
import type { ZodError } from "zod"

import { createApiErrorBody } from "../errors.js"

type ValidationResult =
  | {
      success: true
    }
  | {
      error: ZodError
      success: false
    }

export function validationErrorHook(result: ValidationResult, c: Context) {
  if (result.success) {
    return
  }

  return c.json(
    createApiErrorBody("VALIDATION_FAILED", "Validation failed", {
      details: result.error.issues.map((issue) => ({
        message: issue.message,
        path: issue.path,
      })),
    }),
    400
  )
}
