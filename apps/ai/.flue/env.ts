import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

const postgresUrlSchema = z
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "Expected a Postgres connection string.",
  })

const aiModelProfileSchema = z
  .string()
  .min(1)
  .regex(/^[a-z][a-z0-9]*(?:[-_:][a-z0-9]+)*$/, {
    message:
      "Expected a lowercase AI model profile using letters, numbers, and optional -, _, or : separators.",
  })

const aiGatewayModelSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9][a-z0-9-]*\/[A-Za-z0-9][A-Za-z0-9._:-]*$/, {
    message: "Expected an AI Gateway model id in provider/model format.",
  })

const aiGatewayModelProfilesSchema = z
  .string()
  .optional()
  .transform((value, context) => {
    if (!value) {
      return {}
    }

    let decoded: unknown

    try {
      decoded = JSON.parse(value)
    } catch {
      context.addIssue({
        code: "custom",
        message: "Expected AI_GATEWAY_MODEL_PROFILES to be valid JSON.",
      })

      return z.NEVER
    }

    const parsed = z.record(aiModelProfileSchema, aiGatewayModelSchema).safeParse(decoded)

    if (!parsed.success) {
      context.addIssue({
        code: "custom",
        message: parsed.error.message,
      })

      return z.NEVER
    }

    return parsed.data
  })

const flueApiEnvSchema = {
  AGENT_RUNTIME_SERVICE_TOKEN: z.string().min(32),
  AI_GATEWAY_API_KEY: z.string().min(1).optional(),
  AI_GATEWAY_DEFAULT_MODEL: aiGatewayModelSchema.optional(),
  AI_GATEWAY_MODEL_PROFILES: aiGatewayModelProfilesSchema,
  AI_MODE: z.enum(["fake", "live", "recorded"]).default("fake"),
  AI_MODEL_PROFILE: aiModelProfileSchema.default("default"),
  DATABASE_URL: postgresUrlSchema,
  FLUE_DEFAULT_MODEL: z.string().min(1).optional(),
  VERCEL_OIDC_TOKEN: z.string().min(1).optional(),
} as const

export type FlueApiEnv = {
  readonly AGENT_RUNTIME_SERVICE_TOKEN: string
  readonly AI_GATEWAY_API_KEY?: string
  readonly AI_GATEWAY_DEFAULT_MODEL?: string
  readonly AI_GATEWAY_MODEL_PROFILES: Readonly<Record<string, string>>
  readonly AI_MODE: "fake" | "live" | "recorded"
  readonly AI_MODEL_PROFILE: string
  readonly DATABASE_URL: string
  readonly FLUE_DEFAULT_MODEL?: string
  readonly VERCEL_OIDC_TOKEN?: string
}

export function parseFlueApiEnv(env?: Record<string, unknown>): FlueApiEnv {
  return createEnv({
    server: flueApiEnvSchema,
    runtimeEnvStrict: {
      AGENT_RUNTIME_SERVICE_TOKEN: readEnvString(env, "AGENT_RUNTIME_SERVICE_TOKEN"),
      AI_GATEWAY_API_KEY: readEnvString(env, "AI_GATEWAY_API_KEY"),
      AI_GATEWAY_DEFAULT_MODEL: readEnvString(env, "AI_GATEWAY_DEFAULT_MODEL"),
      AI_GATEWAY_MODEL_PROFILES: readEnvString(env, "AI_GATEWAY_MODEL_PROFILES"),
      AI_MODE: readEnvString(env, "AI_MODE"),
      AI_MODEL_PROFILE: readEnvString(env, "AI_MODEL_PROFILE"),
      DATABASE_URL: readEnvString(env, "DATABASE_URL"),
      FLUE_DEFAULT_MODEL: readEnvString(env, "FLUE_DEFAULT_MODEL"),
      VERCEL_OIDC_TOKEN: readEnvString(env, "VERCEL_OIDC_TOKEN"),
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid Flue API environment.",
          ...issues.map((issue) => {
            const path = issue.path?.join(".") || "environment"

            return `- ${path}: ${issue.message}`
          }),
        ].join("\n")
      )
    },
  })
}

function readEnvString(env: Record<string, unknown> | undefined, key: string): string | undefined {
  const trustedValue = env?.[key]

  if (typeof trustedValue === "string") {
    return trustedValue
  }

  return process.env[key]
}
