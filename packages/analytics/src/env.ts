import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"

const postHogProxyPathSchema = z
  .string()
  .startsWith("/")
  .refine((value) => !value.endsWith("/"), {
    message: "Expected a path without a trailing slash.",
  })

const postHogProjectTokenSchema = z.string().startsWith("phc_", {
  message: "Expected a PostHog project token starting with phc_.",
})

export const createAnalyticsEnv = () =>
  createEnv({
    client: {
      NEXT_PUBLIC_GA_MEASUREMENT_ID: z.string().startsWith("G-").optional(),
      NEXT_PUBLIC_POSTHOG_HOST: z.url().default("https://us.posthog.com"),
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: postHogProjectTokenSchema.optional(),
      NEXT_PUBLIC_POSTHOG_PROXY_PATH: postHogProxyPathSchema.default("/ingest"),
    },
    runtimeEnv: {
      NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
      NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
      NEXT_PUBLIC_POSTHOG_PROXY_PATH: process.env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid analytics environment.",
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

export const env = createAnalyticsEnv()
