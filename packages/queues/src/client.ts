import { PollingQueueClient, QueueClient } from "@vercel/queue"
import { Effect } from "effect"

import {
  env,
  getVercelPollingQueueClientConfigEffect,
  getVercelPollingQueueClientConfig,
  getVercelQueueClientConfig,
  type QueuesEnv,
} from "./env.js"
import type { QueueClientConfigError } from "./errors.js"

export function createVercelQueueClient(queuesEnv: QueuesEnv = env): QueueClient {
  return new QueueClient(getVercelQueueClientConfig(queuesEnv))
}

export function createVercelPollingQueueClient(queuesEnv: QueuesEnv = env): PollingQueueClient {
  return new PollingQueueClient(getVercelPollingQueueClientConfig(queuesEnv))
}

export const createVercelPollingQueueClientEffect = Effect.fn(
  "queues.client.createVercelPollingQueueClient"
)(function* (queuesEnv: QueuesEnv = env) {
  const config = yield* getVercelPollingQueueClientConfigEffect(queuesEnv)

  return new PollingQueueClient(config)
})

export type CreateVercelPollingQueueClientError = QueueClientConfigError
