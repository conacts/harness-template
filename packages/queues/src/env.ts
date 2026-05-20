import { createEnv } from "@t3-oss/env-core"
import type { PollingQueueClientOptions, QueueClientOptions, VercelRegion } from "@vercel/queue"
import { z } from "zod"

import { queueTopicPrefixSchema } from "./topics.js"

export type VercelQueueApiToken = string
export type QueueRegion = VercelRegion

export type QueuesRuntimeEnv = {
  readonly QUEUE_TOPIC_PREFIX?: string
  readonly VERCEL_DEPLOYMENT_ID?: string
  readonly VERCEL_QUEUE_API_TOKEN?: string
  readonly VERCEL_REGION?: string
}

export const vercelQueueApiTokenSchema = z
  .string()
  .min(1, "Expected a Vercel Queue API token.")
  .refine((value) => !/\s/.test(value) && !value.includes("*"), {
    message: "Expected a Vercel Queue API token with no whitespace or placeholder characters.",
  })

export const vercelDeploymentIdSchema = z
  .string()
  .min(1, "Expected a Vercel deployment id.")
  .refine((value) => !/\s/.test(value) && !value.includes("*"), {
    message: "Expected a Vercel deployment id with no whitespace or placeholder characters.",
  })

export const vercelRegionSchema = z
  .string()
  .min(1, "Expected a Vercel region.")
  .regex(/^[A-Za-z0-9_-]+$/, {
    message: "Expected a Vercel region containing only letters, numbers, _ or -.",
  })

export const createQueuesEnv = (runtimeEnv: QueuesRuntimeEnv = process.env) =>
  createEnv({
    server: {
      QUEUE_TOPIC_PREFIX: queueTopicPrefixSchema.optional(),
      VERCEL_DEPLOYMENT_ID: vercelDeploymentIdSchema.optional(),
      VERCEL_QUEUE_API_TOKEN: vercelQueueApiTokenSchema.optional(),
      VERCEL_REGION: vercelRegionSchema.optional(),
    },
    runtimeEnvStrict: {
      QUEUE_TOPIC_PREFIX: runtimeEnv.QUEUE_TOPIC_PREFIX,
      VERCEL_DEPLOYMENT_ID: runtimeEnv.VERCEL_DEPLOYMENT_ID,
      VERCEL_QUEUE_API_TOKEN: runtimeEnv.VERCEL_QUEUE_API_TOKEN,
      VERCEL_REGION: runtimeEnv.VERCEL_REGION,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid Vercel Queues environment.",
          ...issues.map((issue) => {
            const path = issue.path?.join(".") || "environment"

            return `- ${path}: ${issue.message}`
          }),
        ].join("\n")
      )
    },
  })

export type QueuesEnv = ReturnType<typeof createQueuesEnv>

export const env = createQueuesEnv()

export function getQueueTopicPrefix(queuesEnv: QueuesEnv = env): string | undefined {
  return queuesEnv.QUEUE_TOPIC_PREFIX
}

export function getVercelQueueClientConfig(queuesEnv: QueuesEnv = env): QueueClientOptions {
  return removeUndefinedValues({
    deploymentId: queuesEnv.VERCEL_DEPLOYMENT_ID,
    region: queuesEnv.VERCEL_REGION as QueueRegion | undefined,
    token: queuesEnv.VERCEL_QUEUE_API_TOKEN,
  })
}

export function getVercelPollingQueueClientConfig(
  queuesEnv: QueuesEnv = env
): PollingQueueClientOptions {
  if (!queuesEnv.VERCEL_REGION) {
    throw new Error("VERCEL_REGION is required to create a polling Vercel Queue client.")
  }

  return {
    ...getVercelQueueClientConfig(queuesEnv),
    region: queuesEnv.VERCEL_REGION as QueueRegion,
  }
}

function removeUndefinedValues<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T
}
