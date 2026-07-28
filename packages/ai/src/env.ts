import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { aiOperationModeSchema } from "./operations.js"

export type AiRuntimeEnv = {
  readonly AI_GATEWAY_API_KEY?: string
  readonly AI_GATEWAY_DEFAULT_MODEL?: string
  readonly AI_GATEWAY_MODEL_PROFILES?: string
  readonly AI_MODE?: string
  readonly AI_MODEL_PROFILE?: string
  readonly VERCEL_OIDC_TOKEN?: string
}

export const aiModelProfileSchema = z
  .string()
  .min(1, "Expected an AI model profile.")
  .regex(/^[a-z][a-z0-9]*(?:[-_:][a-z0-9]+)*$/, {
    message:
      "Expected a lowercase AI model profile using letters, numbers, and optional -, _, or : separators.",
  })

export const aiGatewayModelSchema = z
  .string()
  .min(1, "Expected an AI Gateway model id.")
  .regex(/^[a-z0-9][a-z0-9-]*\/[A-Za-z0-9][A-Za-z0-9._:-]*$/, {
    message: "Expected an AI Gateway model id in provider/model format.",
  })

const aiGatewayModelProfilesRecordSchema = z.record(aiModelProfileSchema, aiGatewayModelSchema)

export const aiGatewayModelProfilesSchema = z
  .string()
  .optional()
  .transform((value, context) => {
    if (value === undefined || value.length === 0) {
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

    const result = aiGatewayModelProfilesRecordSchema.safeParse(decoded)

    if (!result.success) {
      context.addIssue({
        code: "custom",
        message: result.error.message,
      })

      return z.NEVER
    }

    return result.data
  })

export const createAiEnv = (runtimeEnv: AiRuntimeEnv = process.env) =>
  createEnv({
    server: {
      AI_GATEWAY_API_KEY: z.string().min(1).optional(),
      AI_GATEWAY_DEFAULT_MODEL: aiGatewayModelSchema.optional(),
      AI_GATEWAY_MODEL_PROFILES: aiGatewayModelProfilesSchema,
      AI_MODE: aiOperationModeSchema.default("fake"),
      AI_MODEL_PROFILE: aiModelProfileSchema.default("default"),
      VERCEL_OIDC_TOKEN: z.string().min(1).optional(),
    },
    runtimeEnvStrict: {
      AI_GATEWAY_API_KEY: runtimeEnv.AI_GATEWAY_API_KEY,
      AI_GATEWAY_DEFAULT_MODEL: runtimeEnv.AI_GATEWAY_DEFAULT_MODEL,
      AI_GATEWAY_MODEL_PROFILES: runtimeEnv.AI_GATEWAY_MODEL_PROFILES,
      AI_MODE: runtimeEnv.AI_MODE,
      AI_MODEL_PROFILE: runtimeEnv.AI_MODEL_PROFILE,
      VERCEL_OIDC_TOKEN: runtimeEnv.VERCEL_OIDC_TOKEN,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid AI environment.",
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

export type AiEnv = ReturnType<typeof createAiEnv>

export const env = createAiEnv()
