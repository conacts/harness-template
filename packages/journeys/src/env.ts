import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export type JourneysRuntimeEnv = NodeJS.ProcessEnv

export type JourneysEnv = ReturnType<typeof readJourneysEnv>

export function readJourneysEnv(runtimeEnv: JourneysRuntimeEnv = process.env) {
  loadResolvedHarnessEnv({ env: runtimeEnv })

  return createEnv({
    server: {
      BETTER_AUTH_SECRET: z.string().min(32),
      BETTER_AUTH_URL: z.url(),
      BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
      DATABASE_URL: z
        .url()
        .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
          message: "Expected a Postgres connection string.",
        }),
      HARNESS_API_PORT: z.string().regex(/^\d+$/, {
        message: "Expected a numeric API port.",
      }),
      HARNESS_API_SERVICE_NAME: z.string().min(1),
      HARNESS_API_URL: z.url(),
    },
    runtimeEnvStrict: {
      BETTER_AUTH_SECRET: runtimeEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: runtimeEnv.BETTER_AUTH_URL,
      BLOB_READ_WRITE_TOKEN: runtimeEnv.BLOB_READ_WRITE_TOKEN,
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      HARNESS_API_PORT: runtimeEnv.HARNESS_API_PORT,
      HARNESS_API_SERVICE_NAME: runtimeEnv.HARNESS_API_SERVICE_NAME,
      HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Missing journey runtime environment.",
          "Run `pnpm runtime:setup` before `pnpm test:e2e`, and start the API before journey tests.",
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
}
