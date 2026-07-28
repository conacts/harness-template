import process from "node:process"

import { createEnv } from "@t3-oss/env-core"
import type { PollingQueueClientOptions, QueueClientOptions, VercelRegion } from "@vercel/queue"
import { Effect } from "effect"
import { z } from "zod"

import { runSyncEffectOrThrow } from "./effect.js"
import { QueueClientConfigError } from "./errors.js"
import { queueTopicPrefixSchema } from "./topics.js"

export type QueueRegion = VercelRegion

export type QueuesRuntimeEnv = {
  readonly QUEUE_TOPIC_PREFIX?: string
  readonly VERCEL_DEPLOYMENT_ID?: string
  readonly VERCEL_REGION?: string
}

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
      VERCEL_REGION: vercelRegionSchema.optional(),
    },
    runtimeEnvStrict: {
      QUEUE_TOPIC_PREFIX: runtimeEnv.QUEUE_TOPIC_PREFIX,
      VERCEL_DEPLOYMENT_ID: runtimeEnv.VERCEL_DEPLOYMENT_ID,
      VERCEL_REGION: runtimeEnv.VERCEL_REGION,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid Vercel Queues environment.",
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

export type QueuesEnv = ReturnType<typeof createQueuesEnv>

export const env = createQueuesEnv()

export function getQueueTopicPrefix(queuesEnv: QueuesEnv = env): string | undefined {
  return queuesEnv.QUEUE_TOPIC_PREFIX
}

export function getVercelQueueClientConfig(queuesEnv: QueuesEnv = env): QueueClientOptions {
  const config: QueueClientOptions = {}

  if (queuesEnv.VERCEL_DEPLOYMENT_ID !== undefined && queuesEnv.VERCEL_DEPLOYMENT_ID.length > 0) {
    config.deploymentId = queuesEnv.VERCEL_DEPLOYMENT_ID
  }

  if (queuesEnv.VERCEL_REGION !== undefined && queuesEnv.VERCEL_REGION.length > 0) {
    config.region = queuesEnv.VERCEL_REGION
  }

  return config
}

export function getVercelPollingQueueClientConfig(
  queuesEnv: QueuesEnv = env
): PollingQueueClientOptions {
  return runSyncEffectOrThrow(getVercelPollingQueueClientConfigEffect(queuesEnv))
}

export const getVercelPollingQueueClientConfigEffect = Effect.fn(
  "queues.env.getVercelPollingQueueClientConfig"
)(function* (queuesEnv: QueuesEnv = env) {
  if (queuesEnv.VERCEL_REGION === undefined || queuesEnv.VERCEL_REGION.length === 0) {
    return yield* Effect.fail(
      new QueueClientConfigError({
        operation: "getVercelPollingQueueClientConfig",
      })
    )
  }

  return {
    ...getVercelQueueClientConfig(queuesEnv),
    region: queuesEnv.VERCEL_REGION,
  }
})
