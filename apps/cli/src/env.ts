import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export function createCliEnv(runtimeEnv: NodeJS.ProcessEnv = process.env) {
  return createEnv({
    server: {
      HARNESS_API_DIRECT_URL: z.string().url(),
      HARNESS_API_URL: z.string().url(),
      HARNESS_WORKSPACE: z.string().min(1),
    },
    runtimeEnvStrict: {
      HARNESS_API_DIRECT_URL: runtimeEnv.HARNESS_API_DIRECT_URL,
      HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid CLI environment.",
          "Run `pnpm runtime:setup` before CLI commands.",
          ...issues.map((issue) => {
            const path = issue.path?.join(".") || "environment"

            return `- ${path}: ${issue.message}`
          }),
        ].join("\n")
      )
    },
  })
}

export type CliEnv = ReturnType<typeof createCliEnv>

export function resolveApiBaseUrl(options: {
  apiUrl?: string
  direct?: boolean
  env: CliEnv
}): string {
  if (options.apiUrl) {
    return validateUrl(options.apiUrl)
  }

  return options.direct
    ? options.env.HARNESS_API_DIRECT_URL
    : options.env.HARNESS_API_URL
}

function validateUrl(value: string): string {
  try {
    return new URL(value).toString().replace(/\/$/, "")
  } catch {
    throw new Error(`Invalid API URL: ${value}`)
  }
}
