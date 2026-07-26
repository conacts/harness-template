import { Buffer } from "node:buffer"

import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const flagsSecretGenerateCommand =
  "node -e \"console.log(crypto.randomBytes(32).toString('base64url'))\""

export type FeatureFlagsEnvInput = {
  readonly FLAGS_SECRET?: string
}

const flagsSecretSchema = z.string().refine(isBase64Encoded32ByteSecret, {
  message: `Expected 32 random bytes encoded as base64 or base64url. Generate one with: ${flagsSecretGenerateCommand}`,
})

export function createFeatureFlagsEnv(
  runtimeEnv: FeatureFlagsEnvInput = {
    FLAGS_SECRET: process.env.FLAGS_SECRET,
  }
) {
  return createEnv({
    server: {
      FLAGS_SECRET: flagsSecretSchema.optional(),
    },
    runtimeEnv: {
      FLAGS_SECRET: runtimeEnv.FLAGS_SECRET,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid feature flags environment.",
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

export const keys = () => createFeatureFlagsEnv()

function isBase64Encoded32ByteSecret(value: string): boolean {
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) {
    return false
  }

  try {
    const normalized = value.replaceAll("-", "+").replaceAll("_", "/")
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")

    return Buffer.from(padded, "base64").byteLength === 32
  } catch {
    return false
  }
}
