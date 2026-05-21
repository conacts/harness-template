import type { QueueEventHandlers } from "@repo/queues"

import { createWorkspaceQueueHandlers } from "@repo/workspaces"

export function createDefaultQueueHandlers(): QueueEventHandlers {
  return {
    ...createWorkspaceQueueHandlers(),
  }
}
