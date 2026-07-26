import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

const postgresUrlSchema = z
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "DATABASE_URL must be a Postgres connection string.",
  })

export const env = createEnv({
  server: {
    DATABASE_URL: postgresUrlSchema,
  },
  runtimeEnvStrict: {
    DATABASE_URL: process.env.DATABASE_URL,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid database environment.",
        "Run `pnpm runtime:setup` before database, web, or studio commands.",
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
