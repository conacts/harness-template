import { PollingQueueClient, QueueClient } from "@vercel/queue"

import {
  env,
  getVercelPollingQueueClientConfig,
  getVercelQueueClientConfig,
  type QueuesEnv,
} from "./env.js"

export function createVercelQueueClient(queuesEnv: QueuesEnv = env): QueueClient {
  return new QueueClient(getVercelQueueClientConfig(queuesEnv))
}

export function createVercelPollingQueueClient(queuesEnv: QueuesEnv = env): PollingQueueClient {
  return new PollingQueueClient(getVercelPollingQueueClientConfig(queuesEnv))
}
