import type { Context } from "hono"
import type { ZodError } from "zod"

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
    {
      code: "VALIDATION_FAILED",
      details: result.error.issues.map((issue) => ({
        message: issue.message,
        path: issue.path,
      })),
      error: "Validation failed",
    },
    400
  )
}
