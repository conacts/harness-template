import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const env = createEnv({
  server: {
    EMAIL_DELIVERY_MODE: z.enum(["capture", "resend"]).optional(),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    RESEND_API_KEY: z.string().startsWith("re_").optional(),
    RESEND_FROM: z.email().optional(),
  },
  runtimeEnvStrict: {
    EMAIL_DELIVERY_MODE: process.env.EMAIL_DELIVERY_MODE,
    NODE_ENV: process.env.NODE_ENV,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM: process.env.RESEND_FROM,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid email environment.",
        ...issues.map((issue) => {
          const issuePath =
            issue.path
              ?.map((segment) => String(typeof segment === "object" ? segment.key : segment))
              .join(".") ?? ""
          const path = issuePath.length > 0 ? issuePath : "environment"

          return `- ${path}: ${issue.message}`
        }),
      ].join("\n")
    )
  },
})
