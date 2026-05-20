import type { QueueEventHandlers } from "@repo/queues"

import { createProjectQueueHandlers } from "../projects/queues.js"

export function createDefaultQueueHandlers(): QueueEventHandlers {
  return {
    ...createProjectQueueHandlers(),
  }
}
