import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const env = createEnv({
  server: {
    RESEND_API_KEY: z.string().startsWith("re_").optional(),
    RESEND_FROM: z.string().email().optional(),
  },
  runtimeEnvStrict: {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM: process.env.RESEND_FROM,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid email environment.",
        ...issues.map((issue) => {
          const path = issue.path?.join(".") || "environment"

          return `- ${path}: ${issue.message}`
        }),
      ].join("\n")
    )
  },
})
