import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const env = createEnv({
  server: {
    BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
  },
  runtimeEnvStrict: {
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid storage environment.",
        ...issues.map((issue) => {
          const path = issue.path?.join(".") || "environment"

          return `- ${path}: ${issue.message}`
        }),
      ].join("\n")
    )
  },
})

export function getBlobReadWriteToken() {
  if (!env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("BLOB_READ_WRITE_TOKEN is required for storage writes.")
  }

  return env.BLOB_READ_WRITE_TOKEN
}
