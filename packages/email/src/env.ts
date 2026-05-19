import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const env = createEnv({
  server: {
    RESEND_FROM: z.string().email().optional(),
    RESEND_TOKEN: z.string().startsWith("re_").optional(),
  },
  runtimeEnvStrict: {
    RESEND_FROM: process.env.RESEND_FROM,
    RESEND_TOKEN: process.env.RESEND_TOKEN,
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
